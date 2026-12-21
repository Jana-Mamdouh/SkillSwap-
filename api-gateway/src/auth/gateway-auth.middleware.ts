import { Injectable, NestMiddleware, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { resolveRoute, ServiceRoute } from '../gateway/routes';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Everything that is not a GET needs a user; GETs need one only when they are listed in `protectedGet` (routes.ts). */
export function needsUser(route: ServiceRoute, method: string, path: string): boolean {
  if (method === 'POST' && route.publicPost?.test(path)) return false;
  return !SAFE_METHODS.has(method) || !!route.protectedGet?.test(path);
}

/**
 * AUTHENTICATION (Person 4 shared task: "API Gateway - Authentication & Error Handling")
 * The gateway is the front door, so the JWT is checked here once, before a request reaches a service:
 *   - a token that is invalid / expired              -> 401 (also on public routes)
 *   - a protected route without a token              -> 401
 *   - an internal service-to-service route           -> 404, never forwarded
 * A valid token is forwarded unchanged (each service still verifies it itself), plus `x-user-id` = token `sub`.
 * `x-user-id` coming from outside is removed, so nobody can pretend to be someone else.
 * DEV_BYPASS_AUTH=true (local work): same rule as in the services, the id comes from `x-user-id` and no token is needed.
 */
@Injectable()
export class GatewayAuthMiddleware implements NestMiddleware {
  private readonly devBypass: boolean;
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.devBypass = config.get<string>('DEV_BYPASS_AUTH') === 'true';
    this.secret = config.get<string>('JWT_SECRET') ?? '';
    if (!this.devBypass && !this.secret) throw new Error('JWT_SECRET is required when DEV_BYPASS_AUTH is not "true"');
  }

  use(req: any, _res: any, next: () => void) {
    const resolved = resolveRoute(req.originalUrl);
    if (!resolved || req.method === 'OPTIONS') return next(); // unknown route -> the proxy answers 404
    const { route, upstreamPath } = resolved;
    const path = upstreamPath.split('?')[0];
    if (route.internal?.test(path)) throw new NotFoundException(`No service is routed at ${req.originalUrl.split('?')[0]}`);

    const token = this.tokenOf(req, route, path);
    if (this.devBypass) {
      // a valid token still tells who the user is; anything else is ignored, exactly like in the services
      if (token) try { req.headers['x-user-id'] = this.userIdOf(token); } catch { /* dev mode */ }
      return next();
    }

    delete req.headers['x-user-id'];
    if (token) req.headers['x-user-id'] = this.userIdOf(token);
    else if (needsUser(route, req.method, path)) throw new UnauthorizedException('You must be logged in to do this');
    next();
  }

  private tokenOf(req: any, route: ServiceRoute, path: string): string | undefined {
    const header = req.headers.authorization as string | undefined;
    if (header?.startsWith('Bearer ')) return header.slice(7);
    if (header && !this.devBypass) throw new UnauthorizedException('The Authorization header must be "Bearer <token>"');
    // EventSource (Server-Sent Events) cannot send headers, so that one route may carry the token in the query string
    return route.queryToken?.test(path) ? new URL(req.originalUrl, 'http://gateway').searchParams.get('access_token') || undefined : undefined;
  }

  private userIdOf(token: string): string {
    let payload: any;
    try {
      payload = jwt.verify(token, this.secret);
    } catch (e) {
      throw new UnauthorizedException((e as Error).name === 'TokenExpiredError' ? 'Your session has expired, please log in again' : 'Invalid token');
    }
    if (!payload?.sub) throw new UnauthorizedException('The token must contain the user id (sub)');
    return String(payload.sub);
  }
}
