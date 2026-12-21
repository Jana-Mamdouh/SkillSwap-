import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingsClient } from '../bookings-client/bookings-client.service';
import { AuthHeaders, GoalInfo, GoalsClient } from '../goals-client/goals-client.service';
import { HistoryQueryDto, RecordProgressDto, RecordSessionDto, SetPercentageDto, SyncSessionsDto } from './dto/progress.dto';
import { ProgressEvents, ProgressEventType } from './progress-events.service';
import { milestonePercent, raise, sessionPercent } from './progress.rules';
import { GoalProgress, GoalProgressDocument, ProgressEntry, ProgressEntryDocument } from './progress.schema';

/** Who is calling (user id from the token + the headers to forward to the other services). */
export interface Actor { userId: string; headers: AuthHeaders }
const norm = (s?: string) => (s ?? '').trim().toLowerCase();
const isDuplicateKey = (e: any) => e?.code === 11000;

@Injectable()
export class ProgressService {
  constructor(
    @InjectModel(GoalProgress.name) private readonly progressModel: Model<GoalProgressDocument>,
    @InjectModel(ProgressEntry.name) private readonly entryModel: Model<ProgressEntryDocument>,
    private readonly goals: GoalsClient,
    private readonly bookings: BookingsClient,
    private readonly events: ProgressEvents,
  ) {}

  // ------------------------------------------------------------------ helpers
  /** The progress document of a goal (created on first use, refreshed with the goal's title / milestone count). */
  private current(goal: GoalInfo, userId: string) {
    return this.progressModel.findOneAndUpdate(
      { userId, goalId: goal._id },
      { $set: { goalTitle: goal.title, skillTitle: goal.skillTitle, totalMilestones: goal.milestones.length } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ) as unknown as Promise<GoalProgressDocument>;
  }

  /**
   * Saves a change: history row + current progress, completes / re-opens the goal when 100 % is crossed,
   * and pushes the change to the user's open SSE streams.
   * The history row is written first so a duplicate booking (unique index) aborts before anything else changes.
   */
  private async commit(actor: Actor, goal: GoalInfo, doc: GoalProgressDocument, before: number, type: ProgressEventType, entry: Partial<ProgressEntry>, publish = true) {
    doc.lastActivityAt = new Date();
    doc.completedAt = doc.percentage >= 100 ? doc.completedAt ?? new Date() : undefined;
    let saved: ProgressEntryDocument;
    try {
      saved = await this.entryModel.create({ userId: actor.userId, goalId: goal._id, percentage: doc.percentage, ...entry });
    } catch (e) {
      if (isDuplicateKey(e)) throw new ConflictException('This session was already counted');
      throw e;
    }
    await doc.save();

    if (before < 100 && doc.percentage >= 100) await this.goals.setStatus(goal._id, 'completed', actor.headers);
    else if (before >= 100 && doc.percentage < 100 && goal.status === 'completed') await this.goals.setStatus(goal._id, 'active', actor.headers);

    if (publish) await this.publish(actor.userId, type, goal._id, doc.toObject());
    return { progress: doc.toObject(), entry: saved.toObject() };
  }

  private async publish(userId: string, type: ProgressEventType, goalId: string, progress: any) {
    try {
      this.events.publish(userId, { type, goalId, progress, stats: await this.stats(userId), at: new Date().toISOString() });
    } catch { /* a failed push must never fail the request */ }
  }

  // ------------------------------------------------------------------ record progress
  /** Record learning progress: a note (and optionally the minutes spent). */
  async recordProgress(goalId: string, dto: RecordProgressDto, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    const doc = await this.current(goal, actor.userId);
    const before = doc.percentage;
    if (dto.minutes) doc.totalMinutes += dto.minutes;
    return this.commit(actor, goal, doc, before, 'progress_recorded', { type: 'note', note: dto.note, minutes: dto.minutes });
  }

  /** Update the completion percentage to an exact value. */
  async setPercentage(goalId: string, dto: SetPercentageDto, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    const doc = await this.current(goal, actor.userId);
    const before = doc.percentage;
    doc.percentage = dto.percentage;
    return this.commit(actor, goal, doc, before, 'percentage_updated', { type: 'percentage', note: dto.note ?? `Set to ${dto.percentage}%` });
  }

  // ------------------------------------------------------------------ milestones
  /** Mark a milestone as completed; the percentage rises to (completed / total milestones) if that is higher. */
  async completeMilestone(goalId: string, milestoneId: string, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    const milestone = goal.milestones.find((m) => m._id === milestoneId);
    if (!milestone) throw new NotFoundException('This goal has no such milestone');
    const doc = await this.current(goal, actor.userId);
    if (doc.completedMilestoneIds.includes(milestoneId)) throw new ConflictException('This milestone is already completed');
    const before = doc.percentage;
    doc.completedMilestoneIds.push(milestoneId);
    doc.percentage = raise(doc.percentage, milestonePercent(doc.completedMilestoneIds, goal.milestones.map((m) => m._id)));
    return this.commit(actor, goal, doc, before, 'milestone_completed', { type: 'milestone', milestoneId, milestoneTitle: milestone.title, note: `Completed: ${milestone.title}` });
  }

  /** Undo "completed" on a milestone (clicked by mistake). The percentage is recalculated from milestones and sessions. */
  async reopenMilestone(goalId: string, milestoneId: string, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    const doc = await this.current(goal, actor.userId);
    if (!doc.completedMilestoneIds.includes(milestoneId)) throw new ConflictException('This milestone is not completed');
    const before = doc.percentage;
    const title = goal.milestones.find((m) => m._id === milestoneId)?.title;
    doc.completedMilestoneIds = doc.completedMilestoneIds.filter((id) => id !== milestoneId);
    doc.percentage = Math.max(milestonePercent(doc.completedMilestoneIds, goal.milestones.map((m) => m._id)), sessionPercent(doc.completedSessions));
    return this.commit(actor, goal, doc, before, 'milestone_reopened', { type: 'milestone', milestoneId, milestoneTitle: title, note: `Re-opened: ${title ?? milestoneId}` });
  }

  // ------------------------------------------------------------------ sessions (integration with the Bookings Service)
  /**
   * Record a completed learning session.
   *  - with `bookingId`: the booking is checked in Person 3's Bookings Service (must be the caller's and COMPLETED); a booking counts once.
   *  - without: a manual session.
   */
  async recordSession(goalId: string, dto: RecordSessionDto, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    let minutes = dto.minutes;
    let bookingId: string | undefined;
    if (dto.bookingId) {
      const booking = await this.bookings.getCompleted(dto.bookingId, actor.headers);
      if (booking.status !== 'completed') throw new BadRequestException('Only a completed session can be recorded');
      bookingId = booking.bookingId;
      minutes ??= booking.minutes;
      if (await this.entryModel.exists({ userId: actor.userId, bookingId })) throw new ConflictException('This session was already counted');
    }
    return this.applySession(actor, goal, { bookingId, minutes, note: dto.note ?? 'Completed a learning session' }, 'session_recorded');
  }

  private async applySession(actor: Actor, goal: GoalInfo, s: { bookingId?: string; minutes?: number; note: string }, type: ProgressEventType, publish = true) {
    const doc = await this.current(goal, actor.userId);
    const before = doc.percentage;
    doc.completedSessions += 1;
    doc.totalMinutes += s.minutes ?? 0;
    doc.percentage = raise(doc.percentage, sessionPercent(doc.completedSessions));
    return this.commit(actor, goal, doc, before, type, { type: 'session', note: s.note, bookingId: s.bookingId, minutes: s.minutes }, publish);
  }

  /**
   * Pull the caller's COMPLETED bookings from the Bookings Service and count each new one for the goal that learns the same skill
   * (same `skillId`, or same skill title ignoring case). Already counted bookings are skipped, others are reported as `unmatched`.
   */
  async syncSessions(dto: SyncSessionsDto, actor: Actor) {
    const [completed, goals] = await Promise.all([
      this.bookings.listCompleted(actor.headers),
      dto.goalId ? this.goals.getGoal(dto.goalId, actor.headers).then((g) => [g]) : this.goals.listMine(actor.headers),
    ]);
    const known = new Set((await this.entryModel.find({ userId: actor.userId, bookingId: { $in: completed.map((c) => c.bookingId) } }).select('bookingId').lean()).map((e) => e.bookingId));
    const candidates = [...goals].sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'));

    let recorded = 0, skipped = 0, unmatched = 0;
    const touched = new Map<string, GoalInfo>();
    for (const b of completed) {
      if (known.has(b.bookingId)) { skipped++; continue; }
      const goal = candidates.find((g) => (g.skillId && g.skillId === b.skillId) || (b.skillTitle && norm(g.skillTitle) === norm(b.skillTitle)));
      if (!goal) { unmatched++; continue; }
      try {
        await this.applySession(actor, goal, { bookingId: b.bookingId, minutes: b.minutes, note: `Completed session${b.skillTitle ? `: ${b.skillTitle}` : ''}` }, 'sessions_synced', false);
        recorded++; touched.set(goal._id, goal);
      } catch (e) {
        if (e instanceof ConflictException) skipped++; else throw e;
      }
    }
    for (const goal of touched.values()) {
      const doc = await this.progressModel.findOne({ userId: actor.userId, goalId: goal._id });
      if (doc) await this.publish(actor.userId, 'sessions_synced', goal._id, doc.toObject());
    }
    return { recorded, skipped, unmatched, checked: completed.length };
  }

  // ------------------------------------------------------------------ read
  /** Current progress of one goal (zeros when nothing was recorded yet). */
  async getProgress(goalId: string, actor: Actor) {
    const goal = await this.goals.getGoal(goalId, actor.headers);
    const doc = await this.progressModel.findOne({ userId: actor.userId, goalId }).lean();
    return doc ?? { userId: actor.userId, goalId, goalTitle: goal.title, skillTitle: goal.skillTitle, percentage: 0, completedMilestoneIds: [], totalMilestones: goal.milestones.length, completedSessions: 0, totalMinutes: 0 };
  }

  /** Progress history of one goal, newest first. */
  async history(goalId: string, q: HistoryQueryDto, actor: Actor) {
    await this.goals.getGoal(goalId, actor.headers); // ownership check
    return this.entryModel.find({ userId: actor.userId, goalId, ...(q.type && { type: q.type }) }).sort({ createdAt: -1 }).limit(q.limit ?? 50).lean();
  }

  /** The progress of all my goals. */
  me(userId: string) { return this.progressModel.find({ userId }).sort({ updatedAt: -1 }).lean(); }

  /** Learning statistics (totals + activity of the last 7 days). */
  async stats(userId: string) {
    const rows = await this.progressModel.find({ userId }).lean();
    const since = new Date(); since.setUTCHours(0, 0, 0, 0); since.setUTCDate(since.getUTCDate() - 6);
    const perDay = await this.entryModel.aggregate([
      { $match: { userId, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]);
    const counts = new Map<string, number>(perDay.map((d: any) => [d._id, d.count]));
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(since); d.setUTCDate(since.getUTCDate() + i);
      const date = d.toISOString().slice(0, 10);
      return { date, count: counts.get(date) ?? 0 };
    });
    const last = rows.map((r) => r.lastActivityAt).filter(Boolean).sort((a, b) => +b! - +a!)[0];
    return {
      goalsTracked: rows.length,
      goalsCompleted: rows.filter((r) => r.percentage >= 100).length,
      averagePercentage: rows.length ? Math.round(rows.reduce((s, r) => s + r.percentage, 0) / rows.length) : 0,
      milestonesCompleted: rows.reduce((s, r) => s + r.completedMilestoneIds.length, 0),
      sessionsCompleted: rows.reduce((s, r) => s + r.completedSessions, 0),
      totalMinutes: rows.reduce((s, r) => s + r.totalMinutes, 0),
      lastActivityAt: last ?? null,
      last7Days,
    };
  }

  /** What a new SSE connection receives first (also re-syncs a client that reconnected). */
  async snapshot(userId: string) { return { progress: await this.me(userId), stats: await this.stats(userId) }; }

  /** Called when the goal is deleted in the Goals Service. */
  async removeForGoal(goalId: string, userId: string) {
    const [p, e] = await Promise.all([this.progressModel.deleteMany({ userId, goalId }), this.entryModel.deleteMany({ userId, goalId })]);
    await this.publish(userId, 'goal_removed', goalId, null);
    return { deletedProgress: p.deletedCount, deletedEntries: e.deletedCount };
  }
}
