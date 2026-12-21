import { ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateSkillDto } from './dto/create-skill.dto';
import { QuerySkillsDto } from './dto/query-skills.dto';
import { UpdateSkillDto } from './dto/update-skill.dto';
import { Skill, SkillDocument } from './skill.schema';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class SkillsService {
  constructor(@InjectModel(Skill.name) private readonly skillModel: Model<SkillDocument>) {}

  create(dto: CreateSkillDto, ownerId: string) {
    return this.skillModel.create({ ...dto, ownerId });
  }

  /** Builds the Mongo filter shared by list / filter / search. */
  private buildFilter(query: QuerySkillsDto) {
    const filter: Record<string, any> = {};
    if (query.type) filter.type = query.type;
    if (query.level) filter.level = query.level;
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.ownerId) filter.ownerId = query.ownerId;
    if (query.q?.trim()) {
      const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [{ title: rx }, { description: rx }];
    }
    return filter;
  }

  findAll(query: QuerySkillsDto = {}) {
    return this.skillModel.find(this.buildFilter(query)).sort({ createdAt: -1 }).limit(query.limit ?? 100).lean();
  }

  search(query: QuerySkillsDto) {
    return this.findAll(query);
  }

  async findOne(id: string) {
    const skill = await this.skillModel.findById(id).lean();
    if (!skill) throw new NotFoundException('Skill not found');
    return skill;
  }

  /** Person 6 integration: the Skills service itself queries the review summary. */
  async ownerRating(id: string) {
    const skill = await this.findOne(id);
    try {
      const base = process.env.REVIEWS_SERVICE_URL || 'http://localhost:3009';
      const response = await fetch(`${base}/reviews/user/${encodeURIComponent(skill.ownerId)}/summary`, {signal:AbortSignal.timeout(5000)});
      if (!response.ok) throw Error('Review service error');
      const body = await response.json();
      return body.data ?? body;
    } catch { throw new ServiceUnavailableException('Owner rating temporarily unavailable'); }
  }

  async update(id: string, dto: UpdateSkillDto, ownerId: string) {
    const skill = await this.findOne(id);
    if (skill.ownerId !== ownerId) throw new ForbiddenException('You can only edit your own skills');
    return this.skillModel.findByIdAndUpdate(id, dto, { new: true, runValidators: true }).lean();
  }

  async remove(id: string, ownerId: string) {
    const skill = await this.findOne(id);
    if (skill.ownerId !== ownerId) throw new ForbiddenException('You can only delete your own skills');
    await this.skillModel.findByIdAndDelete(id);
    return { message: 'Skill deleted successfully' };
  }

  /** Skills created strictly after `since` (default: last 60 seconds). */
  recent(since?: string) {
    const date = since ? new Date(since) : new Date(Date.now() - 60_000);
    return this.skillModel.find({ createdAt: { $gt: date } }).sort({ createdAt: -1 }).lean();
  }

  async countByCategory(categoryId: string) {
    return { categoryId, count: await this.skillModel.countDocuments({ categoryId }) };
  }
}
