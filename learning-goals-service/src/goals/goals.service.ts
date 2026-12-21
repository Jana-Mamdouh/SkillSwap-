import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthHeaders, ProgressClient } from '../progress-client/progress-client.service';
import { CreateGoalDto, CreateMilestoneDto } from './dto/create-goal.dto';
import { SetTargetDateDto, UpdateMilestoneDto } from './dto/goal-misc.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalStatus, LearningGoal, LearningGoalDocument } from './goal.schema';

/** A target date may be today or later (the time of day is ignored). */
export function assertNotPast(iso: string) {
  const date = new Date(iso);
  const startOfToday = new Date(); startOfToday.setUTCHours(0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) throw new BadRequestException('Invalid date');
  if (date < startOfToday) throw new BadRequestException('The target completion date cannot be in the past');
  return date;
}

@Injectable()
export class GoalsService {
  constructor(@InjectModel(LearningGoal.name) private readonly model: Model<LearningGoalDocument>, private readonly progress: ProgressClient) {}

  /** The goal as a document, only if it belongs to `userId` (404 unknown, 403 somebody else's). */
  private async owned(id: string, userId: string) {
    const goal = await this.model.findById(id);
    if (!goal) throw new NotFoundException('Learning goal not found');
    if (goal.ownerId !== userId) throw new ForbiddenException('This learning goal is not yours');
    return goal;
  }

  async create(dto: CreateGoalDto, ownerId: string) {
    const { milestones = [], targetDate, ...rest } = dto;
    const created = await this.model.create({
      ...rest,
      ownerId,
      ...(targetDate && { targetDate: assertNotPast(targetDate) }),
      milestones: milestones.map((m, order) => ({ title: m.title, order })),
    });
    return created.toObject();
  }

  /** My goals (optional ?status=). */
  findMine(ownerId: string, status?: GoalStatus) {
    return this.model.find({ ownerId, ...(status && { status }) }).sort({ createdAt: -1 }).lean();
  }

  async findOne(id: string, userId: string) {
    return (await this.owned(id, userId)).toObject();
  }

  async update(id: string, dto: UpdateGoalDto, userId: string) {
    const goal = await this.owned(id, userId);
    const { targetDate, ...rest } = dto;
    goal.set(rest);
    if (targetDate) goal.targetDate = assertNotPast(targetDate);
    return (await goal.save()).toObject();
  }

  async remove(id: string, userId: string, headers: AuthHeaders) {
    const goal = await this.owned(id, userId);
    await goal.deleteOne();
    await this.progress.deleteProgressOfGoal(id, headers);
    return { deleted: true, _id: id };
  }

  /** Set (or remove with null) the target completion date. */
  async setTargetDate(id: string, dto: SetTargetDateDto, userId: string) {
    const goal = await this.owned(id, userId);
    goal.targetDate = dto.targetDate === null ? undefined : assertNotPast(dto.targetDate);
    return (await goal.save()).toObject();
  }

  async setStatus(id: string, status: GoalStatus, userId: string) {
    const goal = await this.owned(id, userId);
    goal.status = status;
    return (await goal.save()).toObject();
  }

  // ---------------- milestones ----------------
  async listMilestones(id: string, userId: string) {
    const goal = await this.owned(id, userId);
    return [...goal.milestones].sort((a, b) => a.order - b.order).map((m) => m.toObject());
  }

  async addMilestone(id: string, dto: CreateMilestoneDto, userId: string) {
    const goal = await this.owned(id, userId);
    if (goal.milestones.length >= 30) throw new BadRequestException('A goal can have at most 30 milestones');
    const order = goal.milestones.reduce((max, m) => Math.max(max, m.order + 1), 0);
    goal.milestones.push({ title: dto.title, order } as any);
    return (await goal.save()).toObject();
  }

  async updateMilestone(id: string, milestoneId: string, dto: UpdateMilestoneDto, userId: string) {
    const goal = await this.owned(id, userId);
    const milestone = goal.milestones.id(milestoneId);
    if (!milestone) throw new NotFoundException('Milestone not found');
    milestone.set(dto);
    return (await goal.save()).toObject();
  }

  async removeMilestone(id: string, milestoneId: string, userId: string) {
    const goal = await this.owned(id, userId);
    const milestone = goal.milestones.id(milestoneId);
    if (!milestone) throw new NotFoundException('Milestone not found');
    milestone.deleteOne();
    return (await goal.save()).toObject();
  }

  // ---------------- public ----------------
  /** Most popular goals: how many different users are learning the same skill (case-insensitive). No personal data. */
  popular(limit = 10) {
    return this.model.aggregate([
      { $group: { _id: { $toLower: '$skillTitle' }, skillTitle: { $first: '$skillTitle' }, categoryId: { $first: '$categoryId' }, learners: { $addToSet: '$ownerId' }, activeGoals: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } }, completedGoals: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } },
      { $project: { _id: 0, skillTitle: 1, categoryId: 1, learners: { $size: '$learners' }, activeGoals: 1, completedGoals: 1 } },
      { $sort: { learners: -1, skillTitle: 1 } },
      { $limit: limit },
    ]);
  }
}
