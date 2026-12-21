import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

/** Headers that identify the user (forwarded as received). */
export type AuthHeaders = Record<string, string>;

/**
 * Calls MY OTHER service (Progress Tracking Service). When a goal is deleted its progress is deleted too.
 * Best effort: if the Progress Service is down the goal is still deleted (the orphan progress is never shown, because
 * the dashboard only displays progress of goals that exist).
 */
@Injectable()
export class ProgressClient {
  private readonly logger = new Logger(ProgressClient.name);
  constructor(private readonly http: HttpService, private readonly config: ConfigService) {}

  async deleteProgressOfGoal(goalId: string, headers: AuthHeaders): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${this.config.get<string>('PROGRESS_SERVICE_URL')}/progress/goals/${goalId}`, { headers }));
    } catch (e: any) {
      this.logger.warn(`Could not delete the progress of goal ${goalId}: ${e?.message}`);
    }
  }
}
