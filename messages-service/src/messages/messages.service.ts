import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConversationsClient } from '../conversations-client/conversations-client.service';
import { Message, MessageDocument } from './message.schema';

export type Auth = { userId?: string; headers: Record<string, string> };
export type UnreadCount = { total: number; byConversation: Record<string, number> };

/** What the API returns for a message: a deleted message keeps its place but loses its text. */
export const toView = (m: any) => ({
  _id: String(m._id),
  conversationId: m.conversationId as string,
  senderId: m.senderId as string,
  content: m.deleted ? '' : m.content,
  readBy: (m.readBy ?? []) as string[],
  recipients: (m.recipients ?? []) as string[],
  deleted: !!m.deleted,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});
export type MessageView = ReturnType<typeof toView>;

@Injectable()
export class MessagesService {
  constructor(
    @InjectModel(Message.name) private readonly model: Model<MessageDocument>,
    private readonly conversations: ConversationsClient,
  ) {}

  /** Send a text message (participants only). Returns the message and who must be notified. */
  async send(conversationId: string, content: string, auth: Required<Auth>) {
    const conv = await this.conversations.assertParticipant(conversationId, auth.userId, auth.headers);
    const recipients = conv.participants.filter((p) => p !== auth.userId);
    const created = await this.model.create({ conversationId, senderId: auth.userId, content: content.trim(), recipients, readBy: [auth.userId] });
    const message = toView(created.toObject());
    this.conversations.recordActivity(conversationId, { messageId: message._id, senderId: auth.userId, text: message.content, at: new Date(message.createdAt).toISOString() });
    return { message, participants: conv.participants };
  }

  /** Message history, oldest -> newest. `before` loads an older page. Public discussions can be read by anyone. */
  async history(conversationId: string, auth: Auth, before?: string, limit = 50) {
    await this.conversations.assertCanRead(conversationId, auth.userId, auth.headers);
    const filter: Record<string, any> = { conversationId };
    if (before) filter.createdAt = { $lt: new Date(before) };
    const page = await this.model.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
    const hasMore = page.length > limit;
    return { messages: page.slice(0, limit).reverse().map(toView), hasMore };
  }

  /** Only the sender can delete a message (soft delete). */
  async remove(messageId: string, userId: string) {
    const m = await this.model.findById(messageId).lean();
    if (!m) throw new NotFoundException('Message not found');
    if (m.senderId !== userId) throw new ForbiddenException('You can only delete your own messages');
    if (m.deleted) return toView(m);
    const updated = await this.model.findByIdAndUpdate(messageId, { deleted: true, deletedAt: new Date(), content: '' }, { new: true }).lean();
    return toView(updated);
  }

  /** Mark one message as read (only a recipient can). */
  async markRead(messageId: string, userId: string) {
    const m = await this.model.findById(messageId).lean();
    if (!m) throw new NotFoundException('Message not found');
    if (m.senderId !== userId && !m.recipients.includes(userId)) throw new ForbiddenException('This message was not sent to you');
    const updated = await this.model.findByIdAndUpdate(messageId, { $addToSet: { readBy: userId } }, { new: true }).lean();
    return toView(updated);
  }

  /** Mark every message of a conversation as read for me (what the chat does when I open it). */
  async markConversationRead(conversationId: string, userId: string) {
    const res = await this.model.updateMany({ conversationId, recipients: userId, readBy: { $ne: userId } }, { $addToSet: { readBy: userId } });
    return { conversationId, userId, updated: res.modifiedCount, readAt: new Date().toISOString() };
  }

  /** Unread messages = sent to me, not read by me, not deleted. Total + per conversation. */
  async unreadCount(userId: string): Promise<UnreadCount> {
    const rows = await this.model.aggregate<{ _id: string; count: number }>([
      { $match: { recipients: userId, readBy: { $ne: userId }, deleted: false } },
      { $group: { _id: '$conversationId', count: { $sum: 1 } } },
    ]);
    const byConversation: Record<string, number> = {};
    let total = 0;
    for (const r of rows) { byConversation[r._id] = r.count; total += r.count; }
    return { total, byConversation };
  }

  isValidId(id: unknown): id is string { return typeof id === 'string' && Types.ObjectId.isValid(id); }
}
