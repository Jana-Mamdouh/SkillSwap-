import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { SERVICE_ROUTES, targetOf } from './routes';

/**
 * Live chat (Person 4): Socket.IO always connects to `/socket.io`, so WebSocket upgrades on that path go to the Messages
 * Service. The user is authenticated there, in the Socket.IO handshake. Browser: io('http://<gateway>/chat').
 */
export function attachLiveChat(app: INestApplication) {
  const logger = new Logger('LiveChat');
  const route = SERVICE_ROUTES.find((r) => r.segment === 'messages')!;
  const proxy = createProxyMiddleware({
    target: targetOf(route, { [route.env]: app.get(ConfigService).get<string>(route.env) }),
    changeOrigin: true,
    on: {
      error: (err, _req, socket: any) => {
        logger.warn(`${route.service} is unreachable: ${err.message}`);
        socket?.destroy?.();
      },
    },
  });
  const server = app.getHttpServer();
  server.setMaxListeners(50); // every service proxy adds one 'close' listener; Node warns above 10
  server.on('upgrade', (req: any, socket: any, head: any) => {
    if (/^\/socket\.io\/?(\?|$)/.test(req.url)) proxy.upgrade(req, socket, head);
    else socket.destroy();
  });
}
