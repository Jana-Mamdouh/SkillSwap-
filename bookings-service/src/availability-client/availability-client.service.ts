import { HttpService } from '@nestjs/axios';
import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface SlotInfo {
  _id: string;
  ownerId: string;
  startAt: string;
  endAt: string;
  status: 'available' | 'reserved';
  skillTitle?: string;
}

export type WebhookEvent = 'booking.created' | 'booking.cancelled' | 'booking.rescheduled' | 'booking.completed';
export interface BookingWebhook { event: WebhookEvent; bookingId: string; slotId: string; previousSlotId?: string }

/**
 * Integration with the Availability Service (same person):
 *  - reads a slot:   GET  {AVAILABILITY_SERVICE_URL}/slots/:id
 *  - WEBHOOK:        POST {AVAILABILITY_SERVICE_URL}/webhooks/bookings   (header x-webhook-secret)
 */
@Injectable()
export class AvailabilityClient {
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('AVAILABILITY_SERVICE_URL'); }

  async getSlot(id: string, headers: Record<string, string>): Promise<SlotInfo> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/slots/${id}`, { headers }));
      const slot = res.data?.data ?? res.data;
      return { ...slot, _id: String(slot._id) };
    } catch (e: any) {
      if (e?.response?.status === 404) throw new NotFoundException('Time slot not found');
      throw new ServiceUnavailableException('Availability Service is unavailable');
    }
  }

  /** Send a booking webhook. 409 (slot already reserved) and 404 (slot gone) are passed on so the caller can react. */
  async sendWebhook(payload: BookingWebhook): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.baseUrl}/webhooks/bookings`, payload, { headers: { 'x-webhook-secret': this.config.get<string>('WEBHOOK_SECRET') ?? '' } }));
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 409) throw new ConflictException('This time slot has just been reserved by someone else');
      if (status === 404) throw new NotFoundException('Time slot not found');
      throw new ServiceUnavailableException('Availability Service is unavailable');
    }
  }
}
