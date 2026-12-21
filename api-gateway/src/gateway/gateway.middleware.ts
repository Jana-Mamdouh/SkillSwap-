import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createProxyMiddleware, RequestHandler } from 'http-proxy-middleware';
import { normalizeUpstreamError, sendError } from '../errors/error-body';
import { resolveRoute, SERVICE_ROUTES, ServiceRoute, targetOf } from './routes';

/**
 * Middleware: forwards `/api/<service>/...` to the right microservice (method, headers, body and the
 * Authorization token are passed on untouched). A service that is down gives 502, one that is too slow 504; an unknown route gives 404.
 * Error answers of the services are rewritten into one common shape (see errors/error-body.ts).
 */
@Injectable()
export class GatewayMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Gateway');
  private readonly proxies = new Map<string, RequestHandler>();

  constructor(private readonly config: ConfigService) {
    for (const route of SERVICE_ROUTES) this.proxies.set(route.segment, this.createProxy(route));
  }

  private createProxy(route: ServiceRoute): RequestHandler {
    // must be longer than the 25 s long polling (Person 2) and the 20 s SSE heartbeat (Person 5)
    const timeoutMs = Number(this.config.get('PROXY_TIMEOUT_MS')) || 60_000;
    return createProxyMiddleware({
      target: targetOf(route, { [route.env]: this.config.get<string>(route.env) }),
      changeOrigin: true,
      // /api/skills/5 -> /skills/5
      pathRewrite: (_path, req: any) => resolveRoute(req.originalUrl)?.upstreamPath ?? _path,
      selfHandleResponse: true, // needed to rewrite error answers; successful ones are streamed untouched (long polling, SSE)
      on: {
        proxyReq: (proxyReq, req: any, res: any) => {
          proxyReq.setTimeout(timeoutMs, () => { req.proxyTimedOut = true; proxyReq.destroy(new Error('timeout')); });
          // the browser left (closed an SSE stream / long poll) -> stop the request to the service too
          res.on('close', () => { if (!res.writableEnded) proxyReq.destroy(); });
        },
        proxyRes: (proxyRes, req: any, res: any) => this.answer(proxyRes, req, res),
        error: (err, req: any, res: any) => {
          if (res.destroyed || res.writableEnded) return; // the browser is gone, nobody to answer
          this.logger.warn(`[${req.requestId}] ${route.service} is unreachable: ${err.message}`);
          if (typeof res.writeHead !== 'function') return;
          if (req.proxyTimedOut) sendError(req, res, 504, `${route.service} took too long to answer`);
          else sendError(req, res, 502, `${route.service} is unavailable`);
        },
      },
    });
  }

  private answer(proxyRes: any, req: any, res: any) {
    const status: number = proxyRes.statusCode ?? 200;
    const headers = { ...proxyRes.headers };
    for (const h of Object.keys(headers)) if (h.startsWith('access-control-')) delete headers[h]; // the gateway's own CORS headers win
    const type = String(headers['content-type'] ?? '');
    if (status < 400 || headers['content-encoding'] || !/json|text/.test(type)) {
      res.writeHead(status, headers);
      proxyRes.on('error', () => res.destroy());
      proxyRes.pipe(res);
      return;
    }
    const chunks: Buffer[] = [];
    proxyRes.on('data', (c: Buffer) => chunks.push(c));
    proxyRes.on('error', () => res.destroy());
    proxyRes.on('end', () => {
      const body = JSON.stringify(normalizeUpstreamError(req, status, Buffer.concat(chunks).toString('utf8')));
      delete headers['transfer-encoding'];
      delete headers.etag;
      res.writeHead(status, { ...headers, 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
      res.end(req.method === 'HEAD' ? undefined : body);
    });
  }

  use(req: any, res: any, next: () => void) {
    const resolved = resolveRoute(req.originalUrl);
    if (!resolved) {
      sendError(req, res, 404, `No service is routed at ${req.originalUrl.split('?')[0]}`);
      return;
    }
    // the query string is not logged: the SSE stream carries the token there
    this.logger.log(`${req.method} ${req.originalUrl.split('?')[0]} -> ${resolved.route.service} [${req.requestId}]`);
    this.proxies.get(resolved.route.segment)!(req, res, next);
  }
}
