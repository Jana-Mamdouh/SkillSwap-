import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';
import { Observable } from 'rxjs';

export type ProgressEventType = 'progress_recorded' | 'percentage_updated' | 'milestone_completed' | 'milestone_reopened' | 'session_recorded' | 'sessions_synced' | 'goal_removed';
export interface ProgressEvent { type: ProgressEventType; goalId: string; progress: any | null; stats: any; at: string }

/**
 * In-memory pub/sub behind the Server-Sent Events stream.
 * Every change of a user's progress calls `publish(userId, event)`; each open `GET /progress/stream` of that user receives it.
 * (Single instance. With several instances, replace the EventEmitter by Redis pub/sub.)
 */
@Injectable()
export class ProgressEvents {
  private readonly emitter = new EventEmitter().setMaxListeners(0);

  publish(userId: string, event: ProgressEvent) { this.emitter.emit(userId, event); }

  /** A stream of this user's events. Unsubscribes automatically when the client disconnects. */
  stream(userId: string): Observable<ProgressEvent> {
    return new Observable<ProgressEvent>((subscriber) => {
      const listener = (e: ProgressEvent) => subscriber.next(e);
      this.emitter.on(userId, listener);
      return () => this.emitter.off(userId, listener);
    });
  }

  listenerCount(userId: string) { return this.emitter.listenerCount(userId); }
}
