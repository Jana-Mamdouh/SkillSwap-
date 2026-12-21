import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface SkillInfo {
  _id: string;
  title: string;
  ownerId: string;
  type: 'offered' | 'wanted';
  level: string;
  categoryId: string;
}

/**
 * Integration with Person 1's Skills Service: GET /skills/:id  ->  { success, data: Skill }
 * Used to make sure the skills of a request really exist and belong to the right users.
 */
@Injectable()
export class SkillsClient {
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('SKILLS_SERVICE_URL'); }

  async getSkill(id: string): Promise<SkillInfo> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/skills/${id}`));
      const skill = res.data?.data ?? res.data;
      return { ...skill, _id: String(skill._id) };
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 404) throw new NotFoundException('Skill not found');
      if (status === 400) throw new BadRequestException('Invalid skill id');
      throw new ServiceUnavailableException('Skills Service is unavailable');
    }
  }
}
