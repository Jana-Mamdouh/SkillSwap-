import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SkillsClient } from '../skills-client/skills-client.service';
import { QueryMatchesDto } from './dto/query-matches.dto';
import { Match, MatchDocument } from './match.schema';
import { applyFilters, computeMatches, computeRecommendations, UserMatch } from './matching.engine';

export interface MatchesResult {
  matches: UserMatch[];
  total: number;
  /** true when the Skills Service was down and the last saved snapshot is returned instead */
  stale: boolean;
  computedAt: string | null;
}

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(@InjectModel(Match.name) private readonly matchModel: Model<MatchDocument>, private readonly skills: SkillsClient) {}

  /**
   * Finds users whose OFFERED skills match my WANTED skills, scores them, saves a snapshot in matching_db
   * and returns the filtered list.
   */
  async myMatches(userId: string, filters: QueryMatchesDto = {}): Promise<MatchesResult> {
    let all: UserMatch[];
    let stale = false;
    let computedAt: Date | null = null;
    try {
      const skills = await this.skills.listAll();
      all = computeMatches(userId, skills);
      computedAt = new Date();
      await this.saveSnapshot(userId, all, computedAt);
    } catch (e) {
      if (!(e instanceof ServiceUnavailableException)) throw e;
      const saved = await this.matchModel.find({ userId }).sort({ score: -1 }).lean();
      if (!saved.length) throw e; // nothing to fall back on -> 503
      all = saved.map((d) => ({ partnerId: d.partnerId, score: d.score, isMutual: d.isMutual, theyOffer: d.theyOffer as any, iOffer: d.iOffer as any }));
      computedAt = saved.reduce((m, d) => (d.computedAt > m ? d.computedAt : m), saved[0].computedAt);
      stale = true;
    }
    const matches = applyFilters(all, { ...filters, limit: filters.limit ?? 50 });
    return { matches, total: matches.length, stale, computedAt: computedAt ? computedAt.toISOString() : null };
  }

  /** "Suggested matches": the strongest matches only (score >= 30 by default), a short list. */
  suggested(userId: string, limit = 6) {
    return this.myMatches(userId, { minScore: 30, limit });
  }

  /** Public, general recommendations for everybody (no user needed). */
  async recommended(limit = 8) {
    const skills = await this.skills.listAll();
    return computeRecommendations(skills, limit);
  }

  private async saveSnapshot(userId: string, matches: UserMatch[], computedAt: Date) {
    try {
      if (matches.length) {
        await this.matchModel.bulkWrite(
          matches.map((m) => ({
            updateOne: {
              filter: { userId, partnerId: m.partnerId },
              update: { $set: { score: m.score, isMutual: m.isMutual, theyOffer: m.theyOffer, iOffer: m.iOffer, computedAt } },
              upsert: true,
            },
          })),
        );
      }
      await this.matchModel.deleteMany({ userId, partnerId: { $nin: matches.map((m) => m.partnerId) } });
    } catch (e: any) {
      // a failing snapshot must never break the response
      this.logger.warn(`Could not save match snapshot: ${e?.message}`);
    }
  }
}
