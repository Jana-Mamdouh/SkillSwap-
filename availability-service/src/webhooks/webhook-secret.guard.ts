import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

/** Guard for the webhook: only a caller that knows the shared secret (header `x-webhook-secret`) may use it. */
@Injectable()
export class WebhookSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const sent = Buffer.from(String(req.headers['x-webhook-secret'] ?? ''));
    const expected = Buffer.from(String(this.config.get('WEBHOOK_SECRET') ?? ''));
    if (sent.length === 0 || sent.length !== expected.length || !timingSafeEqual(sent, expected)) throw new UnauthorizedException('Invalid webhook secret');
    return true;
  }
}
