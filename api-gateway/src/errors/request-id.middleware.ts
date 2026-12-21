import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';

/** Gives every request an id (kept if the caller sent one). It is in the logs, in every error and forwarded to the service. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: any, res: any, next: () => void) {
    const sent = String(req.headers['x-request-id'] ?? '');
    req.requestId = /^[\w.-]{1,100}$/.test(sent) ? sent : randomUUID();
    req.headers['x-request-id'] = req.requestId;
    res.setHeader('x-request-id', req.requestId);
    next();
  }
}
