import { HttpException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import { ConversationsClient } from '../conversations-client/conversations-client.service';
import { allowedOrigins } from '../common/origins';
import { authenticateSocket } from '../common/ws-auth';
import { SendMessageDto } from './dto/send-message.dto';
import { MessageView, MessagesService } from './messages.service';

type Ack = { ok: true; [k: string]: any } | { ok: false; status: number; error: string };
const room = (conversationId: string) => `conv:${conversationId}`;
const userRoom = (userId: string) => `user:${userId}`;

/**
 * REAL-TIME FEATURE: WebSockets (Socket.IO, namespace "/chat", same port as the REST API).
 *
 *  client -> server                         server -> client
 *  conversation:join  {conversationId}       message:new      MessageView           (everyone in the chat)
 *  conversation:leave {conversationId}       message:deleted  {_id, conversationId}
 *  message:send       {conversationId,content} message:read   {conversationId, userId, readAt}
 *  message:read       {conversationId}       typing           {conversationId, userId, isTyping}
 *  message:delete     {messageId}            unread:changed   {}   (to the user's private room -> refresh the badge)
 *  typing             {conversationId,isTyping}
 *
 * Every client->server event answers with an acknowledgement { ok: true, ... } or { ok: false, status, error }.
 * One persistent connection per browser tab: the message reaches the other user instantly, no refresh, no polling.
 */
@WebSocketGateway({ namespace: '/chat', cors: { origin: (origin: string | undefined, cb: (e: Error | null, ok?: boolean) => void) => cb(null, !origin || allowedOrigins().includes(origin)), credentials: true } })
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger('ChatGateway');

  constructor(private readonly messages: MessagesService, private readonly conversations: ConversationsClient, private readonly config: ConfigService) {}

  handleConnection(socket: Socket) {
    try {
      const { userId, headers } = authenticateSocket(socket, { devBypass: this.config.get('DEV_BYPASS_AUTH') === 'true', secret: this.config.get<string>('JWT_SECRET')! });
      socket.data.userId = userId;
      socket.data.headers = headers;
      socket.join(userRoom(userId)); // private room: unread badge updates for every tab of this user
      this.logger.log(`connected ${userId} (${socket.id})`);
    } catch (e: any) {
      socket.emit('auth:error', { error: e?.message === 'jwt expired' ? 'Token expired' : 'Authentication failed' });
      socket.disconnect(true);
    }
  }

  @SubscribeMessage('conversation:join')
  join(@ConnectedSocket() s: Socket, @MessageBody() body: { conversationId?: string }) {
    return this.run(async () => {
      const id = this.id(body?.conversationId);
      await this.conversations.assertCanRead(id, s.data.userId, s.data.headers);
      await s.join(room(id));
      return { conversationId: id };
    });
  }

  @SubscribeMessage('conversation:leave')
  leave(@ConnectedSocket() s: Socket, @MessageBody() body: { conversationId?: string }) {
    return this.run(async () => { await s.leave(room(this.id(body?.conversationId))); return {}; });
  }

  @SubscribeMessage('message:send')
  send(@ConnectedSocket() s: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      const dto = plainToInstance(SendMessageDto, body ?? {});
      const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
      if (errors.length) throw new HttpException(Object.values(errors[0].constraints ?? {})[0] ?? 'Invalid message', 400);
      const { message, participants } = await this.messages.send(dto.conversationId, dto.content, { userId: s.data.userId, headers: s.data.headers });
      this.broadcastNew(message, participants);
      return { message };
    });
  }

  @SubscribeMessage('message:read')
  read(@ConnectedSocket() s: Socket, @MessageBody() body: { conversationId?: string }) {
    return this.run(async () => {
      const id = this.id(body?.conversationId);
      await this.conversations.assertParticipant(id, s.data.userId, s.data.headers);
      const result = await this.messages.markConversationRead(id, s.data.userId);
      this.broadcastRead(result);
      return result;
    });
  }

  @SubscribeMessage('message:delete')
  remove(@ConnectedSocket() s: Socket, @MessageBody() body: { messageId?: string }) {
    return this.run(async () => {
      const message = await this.messages.remove(this.id(body?.messageId, 'messageId'), s.data.userId);
      this.broadcastDeleted(message);
      return { message };
    });
  }

  @SubscribeMessage('typing')
  typing(@ConnectedSocket() s: Socket, @MessageBody() body: { conversationId?: string; isTyping?: boolean }) {
    const id = body?.conversationId;
    if (!id || !s.rooms.has(room(id))) return { ok: false, status: 403, error: 'Join the conversation first' };
    s.to(room(id)).emit('typing', { conversationId: id, userId: s.data.userId, isTyping: !!body.isTyping });
    return { ok: true };
  }

  // ---- broadcasts (also used by the REST controller, so REST and WebSocket clients stay in sync) ----
  broadcastNew(message: MessageView, participants: string[]) {
    this.server.to(room(message.conversationId)).emit('message:new', message);
    participants.filter((p) => p !== message.senderId).forEach((p) => this.server.to(userRoom(p)).emit('unread:changed', { conversationId: message.conversationId }));
  }
  broadcastDeleted(message: MessageView) {
    this.server.to(room(message.conversationId)).emit('message:deleted', { _id: message._id, conversationId: message.conversationId });
    message.recipients.forEach((p: string) => this.server.to(userRoom(p)).emit('unread:changed', { conversationId: message.conversationId }));
  }
  broadcastRead(r: { conversationId: string; userId: string; readAt: string }) {
    this.server.to(room(r.conversationId)).emit('message:read', { conversationId: r.conversationId, userId: r.userId, readAt: r.readAt });
    this.server.to(userRoom(r.userId)).emit('unread:changed', { conversationId: r.conversationId });
  }

  private id(value: unknown, name = 'conversationId'): string {
    if (!this.messages.isValidId(value)) throw new HttpException(`${name} is not a valid id`, 400);
    return value;
  }

  /** Error handling for WebSocket events: never crash the socket, always answer the ack. */
  private async run(fn: () => Promise<Record<string, any>>): Promise<Ack> {
    try {
      return { ok: true, ...(await fn()) };
    } catch (e: any) {
      if (e instanceof HttpException) {
        const body = e.getResponse() as any;
        return { ok: false, status: e.getStatus(), error: typeof body === 'string' ? body : Array.isArray(body?.message) ? body.message.join(', ') : body?.message ?? e.message };
      }
      this.logger.error(e?.stack ?? e);
      return { ok: false, status: 500, error: 'Internal server error' };
    }
  }
}
