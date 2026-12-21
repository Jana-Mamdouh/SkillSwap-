import { ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ExchangeRequestInfo {
  _id: string;
  fromUserId: string;
  toUserId: string;
  requestedSkillTitle: string;
  offeredSkillTitle?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
}

/**
 * Integration with Person 2's Exchange Requests Service:  GET /requests/:id  ->  { success, data: ExchangeRequest }
 * That route only answers to the sender / receiver, so we call it WITH THE CALLER'S OWN credentials
 * (Bearer token, or x-user-id in dev mode). This way Person 2's service itself proves the caller belongs to the request.
 */
@Injectable()
export class RequestsClient {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('REQUESTS_SERVICE_URL'); }

  async getRequest(id: string, authHeaders: Record<string, string>): Promise<ExchangeRequestInfo> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/requests/${id}`, { headers: authHeaders, signal: AbortSignal.timeout(5000) });
    } catch {
      throw new ServiceUnavailableException('Exchange Requests Service is unavailable');
    }
    if (res.status === 404 || res.status === 400) throw new NotFoundException('Exchange request not found');
    if (res.status === 403 || res.status === 401) throw new ForbiddenException('You are not part of this exchange request');
    if (!res.ok) throw new ServiceUnavailableException('Exchange Requests Service is unavailable');
    const body: any = await res.json();
    const r = body?.data ?? body;
    return { ...r, _id: String(r._id) };
  }
}
