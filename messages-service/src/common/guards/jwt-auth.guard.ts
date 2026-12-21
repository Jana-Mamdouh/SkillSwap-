import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * Guard: verifies the JWT issued by the team's Authentication Service (same guard as Person 1 / Person 2).
 * The token must contain `sub` (user id). Routes marked @Public() skip the check.
 * DEV_BYPASS_AUTH=true is for local testing only (reads the user id from `x-user-id`).
 *
 * It also keeps `req.authHeaders` = the caller's own credentials, so this service can call another
 * service ON BEHALF of the same user (e.g. Conversations -> Exchange Requests).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();

    if (this.config.get('DEV_BYPASS_AUTH') === 'true') {
      const sub = (req.headers['x-user-id'] as string) || 'local-demo-user';
      req.user = { sub };
      req.authHeaders = { 'x-user-id': sub };
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    const header = req.headers.authorization as string | undefined;

    if (!header?.startsWith('Bearer ')) {
      if (isPublic) return true;
      throw new UnauthorizedException('Missing Bearer token');
    }
    try {
      const payload = jwt.verify(header.slice(7), this.config.get<string>('JWT_SECRET')!) as any;
      if (!payload.sub) throw new Error('JWT must contain sub');
      req.user = payload;
      req.authHeaders = { Authorization: header };
      return true;
    } catch {
      if (isPublic) return true;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
