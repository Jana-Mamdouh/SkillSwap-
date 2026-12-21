import { HttpService } from '@nestjs/axios';
import { ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface ExchangeRequestInfo {
  _id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  requestedSkillId: string;
  requestedSkillTitle: string;
}

/**
 * INTEGRATION with Person 2's Exchange Requests Service:
 *   GET {REQUESTS_SERVICE_URL}/requests/:id  ->  { success, data: ExchangeRequest }   (sender or receiver only; the caller's identity is forwarded)
 * A session can be linked to an ACCEPTED request between the two users.
 */
@Injectable()
export class RequestsClient {
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('REQUESTS_SERVICE_URL'); }

  async getRequest(id: string, headers: Record<string, string>): Promise<ExchangeRequestInfo> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/requests/${id}`, { headers }));
      const r = res.data?.data ?? res.data;
      return { ...r, _id: String(r._id) };
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 404 || status === 400) throw new NotFoundException('Exchange request not found');
      if (status === 403) throw new ForbiddenException('This exchange request is not yours');
      throw new ServiceUnavailableException('Exchange Requests Service is unavailable');
    }
  }
}
