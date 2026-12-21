import * as jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';

/**
 * Authenticates a WebSocket connection ONCE, during the handshake (same rules as JwtAuthGuard):
 *   real mode : io(url, { auth: { token: '<JWT>' } })      (or an "Authorization: Bearer" header)
 *   dev mode  : io(url, { auth: { userId: 'alice' } })      (only when DEV_BYPASS_AUTH=true)
 * Returns the user id + the headers to use when this socket calls another service, or throws.
 */
export function authenticateSocket(socket: Socket, opts: { devBypass: boolean; secret: string }): { userId: string; headers: Record<string, string> } {
  const auth = (socket.handshake.auth ?? {}) as { token?: string; userId?: string };
  if (opts.devBypass) {
    const userId = String(auth.userId || socket.handshake.headers['x-user-id'] || 'local-demo-user');
    return { userId, headers: { 'x-user-id': userId } };
  }
  const header = socket.handshake.headers.authorization;
  const token = auth.token || (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
  if (!token) throw new Error('Missing token');
  const payload = jwt.verify(token, opts.secret) as any;
  if (!payload?.sub) throw new Error('JWT must contain sub');
  return { userId: String(payload.sub), headers: { Authorization: `Bearer ${token}` } };
}
