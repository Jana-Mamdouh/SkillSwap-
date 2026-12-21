import { HttpService } from '@nestjs/axios';
import { ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export type AuthHeaders = Record<string, string>;

/** The part of a Booking that Progress Tracking needs. */
export interface CompletedSession {
  bookingId: string;
  status: string;
  skillTitle?: string;
  skillId?: string;
  minutes?: number;
  completedAt?: string;
}

/**
 * INTEGRATION with Person 3's Bookings Service (completed sessions count toward the learner's progress).
 * Contract (see DOCUMENTATION_PERSON5.md §8) — both routes act on behalf of the caller (JWT / x-user-id is forwarded):
 *   GET {BOOKINGS_SERVICE_URL}/bookings?status=completed  ->  { success, data: [booking] }   (the caller's own sessions)
 *   GET {BOOKINGS_SERVICE_URL}/bookings/:id               ->  { success, data: booking }
 * where booking = { _id, status, skillTitle?, skillId?, durationMinutes?, completedAt? }.
 * Field names are read tolerantly (see `normalize`) so a small difference in Person 3's naming does not break the integration.
 */
@Injectable()
export class BookingsClient {
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('BOOKINGS_SERVICE_URL'); }

  static normalize(b: any): CompletedSession {
    const minutes = Number(b.durationMinutes ?? b.duration ?? b.minutes);
    return {
      bookingId: String(b._id ?? b.id),
      status: String(b.status ?? ''),
      skillTitle: b.skillTitle ?? b.skill?.title ?? b.topic,
      skillId: b.skillId ? String(b.skillId) : b.skill?._id ? String(b.skill._id) : undefined,
      minutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : undefined,
      completedAt: b.completedAt ?? b.updatedAt,
    };
  }

  /** The caller's sessions that are marked as completed. */
  async listCompleted(headers: AuthHeaders): Promise<CompletedSession[]> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/bookings`, { headers, params: { status: 'completed' } }));
      const list: any[] = res.data?.data ?? res.data ?? [];
      return list.map(BookingsClient.normalize).filter((b) => b.status === 'completed');
    } catch {
      throw new ServiceUnavailableException('Bookings Service is unavailable');
    }
  }

  /** One booking of the caller; it must exist and be completed. */
  async getCompleted(bookingId: string, headers: AuthHeaders): Promise<CompletedSession> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/bookings/${encodeURIComponent(bookingId)}`, { headers }));
      return BookingsClient.normalize(res.data?.data ?? res.data);
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 404 || status === 400) throw new NotFoundException('Booking not found');
      if (status === 403) throw new ForbiddenException('This booking is not yours');
      throw new ServiceUnavailableException('Bookings Service is unavailable');
    }
  }
}
