import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

/**
 * In-memory pub/sub used by HTTP long polling: when a request changes we notify both users,
 * which wakes up their pending `GET /requests/updates` calls immediately.
 * (Single instance. The long-poll loop also re-checks the DB every few seconds as a safety net.)
 */
@Injectable()
export class RequestEvents {
  private readonly emitter = new EventEmitter().setMaxListeners(0);

  notify(...userIds: string[]) { new Set(userIds).forEach((id) => this.emitter.emit(id)); }

  /** returns an unsubscribe function */
  subscribe(userId: string, listener: () => void): () => void {
    this.emitter.on(userId, listener);
    return () => this.emitter.off(userId, listener);
  }
}
