import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * Guard: verifies the JWT issued by the team's Authentication Service.
 * The token must contain `sub` (user id). Routes marked @Public() skip the check.
 * The browser's EventSource (SSE) cannot send headers, so the token may also come as `?access_token=`.
 * DEV_BYPASS_AUTH=true is for local testing only (reads the user id from `x-user-id` or `?userId=`).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();

    if (this.config.get('DEV_BYPASS_AUTH') === 'true') {
      req.user = { sub: (req.headers['x-user-id'] as string) || (req.query?.userId as string) || 'local-demo-user' };
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    const header = req.headers.authorization as string | undefined;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : (req.query?.access_token as string | undefined);

    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException('Missing Bearer token');
    }
    try {
      const payload = jwt.verify(token, this.config.get<string>('JWT_SECRET')!) as any;
      if (!payload.sub) throw new Error('JWT must contain sub');
      req.user = payload;
      return true;
    } catch {
      if (isPublic) return true;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
