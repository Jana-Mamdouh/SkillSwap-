'use client';
// ONE Socket.IO connection per browser tab, shared by the live chat page and the unread badge in the menu.
// Authentication happens once, in the handshake: { token } with the Auth Service JWT, or { userId } in dev mode.
import { io, Socket } from 'socket.io-client';
import { CHAT_SOCKET_URL, getCurrentUserId } from './api';

let socket: Socket | null = null;
let identity = '';

export function getChatSocket(): Socket {
  const token = localStorage.getItem('token');
  const id = token ? `t:${token}` : `u:${getCurrentUserId()}`;
  if (socket && identity === id) return socket;
  socket?.disconnect(); // identity changed (other user chosen on /dev-login) -> new connection
  identity = id;
  socket = io(`${CHAT_SOCKET_URL}/chat`, {
    auth: token ? { token } : { userId: getCurrentUserId() },
    transports: ['websocket'], // real WebSocket only (no HTTP polling fallback)
    reconnectionDelayMax: 5000,
  });
  return socket;
}

/** emit + wait for the server's acknowledgement { ok, ... } (rejects on { ok:false } or after 8 s). */
export function emitAck<T = any>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    getChatSocket().timeout(8000).emit(event, payload, (err: Error | null, res: any) => {
      if (err) return reject(new Error('The chat server did not answer'));
      if (!res?.ok) return reject(new Error(res?.error || 'Action failed'));
      resolve(res as T);
    });
  });
}
