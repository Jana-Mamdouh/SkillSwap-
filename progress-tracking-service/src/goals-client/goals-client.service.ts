import { HttpService } from '@nestjs/axios';
import { ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export type AuthHeaders = Record<string, string>;
export interface GoalInfo {
  _id: string;
  ownerId: string;
  title: string;
  skillTitle: string;
  skillId?: string;
  status: 'active' | 'completed' | 'paused';
  milestones: { _id: string; title: string; order: number }[];
}

/**
 * Calls MY OTHER service (Learning Goals Service) with the caller's identity.
 * The Goals Service decides who may see a goal, so the Progress Service never trusts a goal id from the client.
 */
@Injectable()
export class GoalsClient {
  private readonly logger = new Logger(GoalsClient.name);
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  private get baseUrl() { return this.config.get<string>('GOALS_SERVICE_URL'); }

  private static normalize(g: any): GoalInfo {
    return { ...g, _id: String(g._id), milestones: (g.milestones ?? []).map((m: any) => ({ ...m, _id: String(m._id) })) };
  }

  /** The goal, only if it belongs to the caller. */
  async getGoal(goalId: string, headers: AuthHeaders): Promise<GoalInfo> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/goals/${goalId}`, { headers }));
      return GoalsClient.normalize(res.data?.data ?? res.data);
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 404) throw new NotFoundException('Learning goal not found');
      if (status === 403) throw new ForbiddenException('This learning goal is not yours');
      if (status === 401) throw new UnauthorizedException('Invalid or expired token');
      throw new ServiceUnavailableException('Learning Goals Service is unavailable');
    }
  }

  /** All goals of the caller. */
  async listMine(headers: AuthHeaders): Promise<GoalInfo[]> {
    try {
      const res = await firstValueFrom(this.http.get(`${this.baseUrl}/goals`, { headers }));
      return (res.data?.data ?? res.data).map(GoalsClient.normalize);
    } catch {
      throw new ServiceUnavailableException('Learning Goals Service is unavailable');
    }
  }

  /** Best effort: the goal becomes "completed" at 100% (and "active" again if the percentage drops). */
  async setStatus(goalId: string, status: 'active' | 'completed', headers: AuthHeaders): Promise<void> {
    try {
      await firstValueFrom(this.http.patch(`${this.baseUrl}/goals/${goalId}/status`, { status }, { headers }));
    } catch (e: any) {
      this.logger.warn(`Could not set goal ${goalId} to ${status}: ${e?.message}`);
    }
  }
}
