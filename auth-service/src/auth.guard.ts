import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private config:ConfigService) {}
  canActivate(ctx:ExecutionContext) {
    const req=ctx.switchToHttp().getRequest();
    try {
      const header=req.headers.authorization;
      if(typeof header!=='string'||!header.startsWith('Bearer ')) throw Error();
      const p=jwt.verify(header.slice(7),this.config.getOrThrow<string>('JWT_SECRET'),{algorithms:['HS256']}) as jwt.JwtPayload;
      if(typeof p.sub!=='string') throw Error();
      req.user=p; return true;
    } catch { throw new UnauthorizedException('Missing or invalid session'); }
  }
}
