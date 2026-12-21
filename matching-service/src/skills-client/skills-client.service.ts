import { HttpService } from '@nestjs/axios';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { SkillLite } from '../matching/matching.engine';

/**
 * Integration with Person 1's Skills Service (public GET endpoints, no token needed).
 * Contract: GET /skills?type=offered|wanted&limit=200  ->  { success, data: Skill[] }
 * Skills Service caps `limit` at 200, so we read the 200 newest skills of each type.
 */
@Injectable()
export class SkillsClient {
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('SKILLS_SERVICE_URL'); }

  private async list(type: 'offered' | 'wanted'): Promise<SkillLite[]> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/skills`, { params: { type, limit: 200 } }));
      return (res.data?.data ?? res.data) as SkillLite[];
    } catch {
      throw new ServiceUnavailableException('Skills Service is unavailable');
    }
  }

  /** Offered + wanted skills of every user. */
  async listAll(): Promise<SkillLite[]> {
    const [offered, wanted] = await Promise.all([this.list('offered'), this.list('wanted')]);
    return [...offered, ...wanted].map((s) => ({ ...s, _id: String(s._id) }));
  }
}
