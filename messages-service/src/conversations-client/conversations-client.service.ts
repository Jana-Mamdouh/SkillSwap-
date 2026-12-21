import { ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ConversationInfo {
  _id: string;
  type: 'direct' | 'group';
  isPublic: boolean;
  participants: string[];
}

const CACHE_MS = 5_000;

/**
 * Talks to my Conversations Service:
 *  - GET  /conversations/:id           who may read / write a conversation (called with the user's own credentials)
 *  - POST /conversations/:id/activity  after each new message (internal key)
 * Conversation info is cached for 5 s so a busy chat does not call the other service for every message.
 */
@Injectable()
export class ConversationsClient {
  private readonly logger = new Logger(ConversationsClient.name);
  private readonly cache = new Map<string, { at: number; value: ConversationInfo }>();

  constructor(private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('CONVERSATIONS_SERVICE_URL'); }

  async get(conversationId: string, authHeaders: Record<string, string> = {}): Promise<ConversationInfo> {
    const hit = this.cache.get(conversationId);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

    const res = await this.fetchConversation(conversationId, authHeaders);
    if (res.status === 404 || res.status === 400) throw new NotFoundException('Conversation not found');
    if (res.status === 401) throw new UnauthorizedException('Log in to see this conversation');
    if (res.status === 403) throw new ForbiddenException('You are not a participant of this conversation');
    if (!res.ok) throw new ServiceUnavailableException('Conversations Service is unavailable');
    const body: any = await res.json();
    const c = body?.data ?? body;
    const value: ConversationInfo = { _id: String(c._id), type: c.type, isPublic: !!c.isPublic, participants: c.participants ?? [] };
    this.cache.set(conversationId, { at: Date.now(), value });
    return value;
  }

  /** Only a read, so it is safe to repeat: one slow answer (e.g. a MongoDB Atlas hiccup) must not break the chat. */
  private async fetchConversation(conversationId: string, headers: Record<string, string>): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fetch(`${this.baseUrl}/conversations/${conversationId}`, { headers, signal: AbortSignal.timeout(5000) });
      } catch (e) {
        this.logger.warn(`GET conversation ${conversationId}, attempt ${attempt}: ${(e as Error)?.message}`);
        if (attempt === 2) throw new ServiceUnavailableException('Conversations Service is unavailable');
      }
    }
  }

  /** Read access: participants, or anyone for a public discussion. */
  async assertCanRead(conversationId: string, userId: string | undefined, authHeaders: Record<string, string>) {
    const c = await this.get(conversationId, authHeaders);
    if (!c.isPublic && (!userId || !c.participants.includes(userId))) {
      this.cache.delete(conversationId);
      throw new ForbiddenException('You are not a participant of this conversation');
    }
    return c;
  }

  /** Write access: participants only (join a public discussion first). */
  async assertParticipant(conversationId: string, userId: string, authHeaders: Record<string, string>) {
    let c = await this.get(conversationId, authHeaders);
    if (!c.participants.includes(userId)) {
      // maybe the user JUST joined: re-check once without the cache
      this.cache.delete(conversationId);
      c = await this.get(conversationId, authHeaders);
      if (!c.participants.includes(userId)) throw new ForbiddenException(c.isPublic ? 'Join this discussion before writing in it' : 'You are not a participant of this conversation');
    }
    return c;
  }

  /** Fire-and-forget: a failure here must never fail the message itself. */
  recordActivity(conversationId: string, activity: { messageId: string; senderId: string; text: string; at: string }) {
    fetch(`${this.baseUrl}/conversations/${conversationId}/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-key': this.config.get<string>('INTERNAL_API_KEY')! },
      body: JSON.stringify(activity),
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => { if (!r.ok) this.logger.warn(`activity update for ${conversationId} -> ${r.status}`); })
      .catch((e) => this.logger.warn(`activity update for ${conversationId} failed: ${e?.message}`));
  }
}
