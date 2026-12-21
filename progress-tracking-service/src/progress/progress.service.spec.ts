import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ProgressEvents } from './progress-events.service';
import { ProgressService } from './progress.service';

const GOAL = '507f1f77bcf86cd799439011';
const M = ['507f1f77bcf86cd799439021', '507f1f77bcf86cd799439022', '507f1f77bcf86cd799439023', '507f1f77bcf86cd799439024'];
const actor = { userId: 'alice', headers: { 'x-user-id': 'alice' } };
const chain = (v: any) => { const c: any = { sort: () => c, limit: () => c, select: () => c, lean: async () => v }; return c; };

const goal = (over: any = {}) => ({ _id: GOAL, ownerId: 'alice', title: 'Learn Python', skillTitle: 'Python', status: 'active', milestones: M.map((_id, order) => ({ _id, title: `Step ${order + 1}`, order })), ...over });
const progressDoc = (over: any = {}) => {
  const d: any = { userId: 'alice', goalId: GOAL, percentage: 0, completedMilestoneIds: [], completedSessions: 0, totalMinutes: 0, save: jest.fn(async () => d), toObject: () => ({ ...d }), ...over };
  return d;
};

describe('ProgressService', () => {
  let progressModel: any, entryModel: any, goals: any, bookings: any, events: ProgressEvents, service: ProgressService, doc: any;
  const published: any[] = [];

  beforeEach(() => {
    published.length = 0;
    doc = progressDoc();
    progressModel = { findOneAndUpdate: jest.fn(async () => doc), find: jest.fn(() => chain([])), findOne: jest.fn(), deleteMany: jest.fn(async () => ({ deletedCount: 1 })) };
    entryModel = { create: jest.fn(async (d) => ({ toObject: () => ({ ...d }) })), exists: jest.fn(async () => null), find: jest.fn(() => chain([])), aggregate: jest.fn(async () => []), deleteMany: jest.fn(async () => ({ deletedCount: 2 })) };
    goals = { getGoal: jest.fn(async () => goal()), listMine: jest.fn(async () => [goal()]), setStatus: jest.fn(async () => undefined) };
    bookings = { getCompleted: jest.fn(), listCompleted: jest.fn() };
    events = new ProgressEvents();
    events.stream('alice').subscribe((e) => published.push(e));
    service = new ProgressService(progressModel, entryModel, goals, bookings, events);
  });

  describe('milestones', () => {
    it('completing 1 of 4 milestones -> 25 %, a history row is written and the change is pushed (SSE)', async () => {
      const res: any = await service.completeMilestone(GOAL, M[0], actor);
      expect(res.progress.percentage).toBe(25);
      expect(entryModel.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'milestone', milestoneId: M[0], percentage: 25 }));
      expect(doc.save).toHaveBeenCalled();
      expect(published).toHaveLength(1);
      expect(published[0]).toMatchObject({ type: 'milestone_completed', goalId: GOAL });
      expect(published[0].progress.percentage).toBe(25);
    });
    it('completing the last milestone -> 100 % and the goal becomes "completed" in the Goals Service', async () => {
      doc = progressDoc({ percentage: 75, completedMilestoneIds: M.slice(0, 3) });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      const res: any = await service.completeMilestone(GOAL, M[3], actor);
      expect(res.progress.percentage).toBe(100);
      expect(res.progress.completedAt).toBeInstanceOf(Date);
      expect(goals.setStatus).toHaveBeenCalledWith(GOAL, 'completed', actor.headers);
    });
    it('a milestone cannot be completed twice (409) and an unknown one is 404', async () => {
      doc = progressDoc({ completedMilestoneIds: [M[0]] });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      await expect(service.completeMilestone(GOAL, M[0], actor)).rejects.toBeInstanceOf(ConflictException);
      await expect(service.completeMilestone(GOAL, '507f1f77bcf86cd7994390ff', actor)).rejects.toBeInstanceOf(NotFoundException);
    });
    it('a manual percentage higher than the milestones is not lowered by completing a milestone', async () => {
      doc = progressDoc({ percentage: 80 });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      const res: any = await service.completeMilestone(GOAL, M[0], actor);
      expect(res.progress.percentage).toBe(80);
    });
    it('re-opening a milestone recalculates from milestones and sessions; a completed goal becomes active again', async () => {
      goals.getGoal.mockResolvedValue(goal({ status: 'completed' }));
      doc = progressDoc({ percentage: 100, completedMilestoneIds: [...M], completedSessions: 2 });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      const res: any = await service.reopenMilestone(GOAL, M[3], actor);
      expect(res.progress.percentage).toBe(75);
      expect(res.progress.completedAt).toBeUndefined();
      expect(goals.setStatus).toHaveBeenCalledWith(GOAL, 'active', actor.headers);
      await expect(service.reopenMilestone(GOAL, M[3], actor)).rejects.toBeInstanceOf(ConflictException); // already open
    });
  });

  describe('percentage and notes', () => {
    it('setPercentage sets the exact value', async () => {
      const res: any = await service.setPercentage(GOAL, { percentage: 40 }, actor);
      expect(res.progress.percentage).toBe(40);
      expect(published[0].type).toBe('percentage_updated');
    });
    it('recordProgress stores the note and adds the minutes, the percentage is untouched', async () => {
      doc = progressDoc({ percentage: 30, totalMinutes: 10 });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      const res: any = await service.recordProgress(GOAL, { note: 'Loops', minutes: 45 }, actor);
      expect(res.progress).toMatchObject({ percentage: 30, totalMinutes: 55 });
      expect(entryModel.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'note', note: 'Loops', minutes: 45 }));
    });
    it('the goal is checked first (ownership is decided by the Goals Service)', async () => {
      goals.getGoal.mockRejectedValue(new NotFoundException());
      await expect(service.setPercentage(GOAL, { percentage: 10 }, actor)).rejects.toBeInstanceOf(NotFoundException);
      expect(entryModel.create).not.toHaveBeenCalled();
    });
  });

  describe('sessions (Bookings integration)', () => {
    it('a completed booking counts: +1 session, minutes from the booking, +10 %', async () => {
      bookings.getCompleted.mockResolvedValue({ bookingId: 'b1', status: 'completed', minutes: 60 });
      const res: any = await service.recordSession(GOAL, { bookingId: 'b1' }, actor);
      expect(res.progress).toMatchObject({ completedSessions: 1, totalMinutes: 60, percentage: 10 });
      expect(entryModel.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'session', bookingId: 'b1', minutes: 60 }));
    });
    it('a booking that is not completed is rejected', async () => {
      bookings.getCompleted.mockResolvedValue({ bookingId: 'b1', status: 'confirmed' });
      await expect(service.recordSession(GOAL, { bookingId: 'b1' }, actor)).rejects.toBeInstanceOf(BadRequestException);
    });
    it('the same booking cannot be counted twice (pre-check and unique index)', async () => {
      bookings.getCompleted.mockResolvedValue({ bookingId: 'b1', status: 'completed' });
      entryModel.exists.mockResolvedValue({ _id: 'x' });
      await expect(service.recordSession(GOAL, { bookingId: 'b1' }, actor)).rejects.toBeInstanceOf(ConflictException);
      entryModel.exists.mockResolvedValue(null);
      entryModel.create.mockRejectedValue({ code: 11000 });
      await expect(service.recordSession(GOAL, { bookingId: 'b1' }, actor)).rejects.toBeInstanceOf(ConflictException);
      expect(doc.save).not.toHaveBeenCalled(); // nothing changed
    });
    it('a manual session needs no booking (Bookings Service is not called)', async () => {
      const res: any = await service.recordSession(GOAL, { minutes: 30 }, actor);
      expect(res.progress.completedSessions).toBe(1);
      expect(bookings.getCompleted).not.toHaveBeenCalled();
    });
    it('ten sessions reach 100 %', async () => {
      doc = progressDoc({ percentage: 90, completedSessions: 9 });
      progressModel.findOneAndUpdate.mockResolvedValue(doc);
      const res: any = await service.recordSession(GOAL, {}, actor);
      expect(res.progress.percentage).toBe(100);
      expect(goals.setStatus).toHaveBeenCalledWith(GOAL, 'completed', actor.headers);
    });
  });

  describe('syncSessions', () => {
    it('counts new bookings of the matching goal, skips counted ones, reports unmatched ones', async () => {
      bookings.listCompleted.mockResolvedValue([
        { bookingId: 'b1', status: 'completed', skillTitle: 'Python', minutes: 60 },     // already counted
        { bookingId: 'b2', status: 'completed', skillTitle: ' python ', minutes: 30 },   // new, same skill (case/space ignored)
        { bookingId: 'b3', status: 'completed', skillTitle: 'Cooking' },                 // no goal for it
      ]);
      entryModel.find.mockReturnValue(chain([{ bookingId: 'b1' }]));
      progressModel.findOne.mockResolvedValue(doc);
      const res = await service.syncSessions({}, actor);
      expect(res).toEqual({ recorded: 1, skipped: 1, unmatched: 1, checked: 3 });
      expect(doc.completedSessions).toBe(1);
      expect(doc.totalMinutes).toBe(30);
      expect(published.map((e) => e.type)).toEqual(['sessions_synced']); // ONE push for the whole sync
    });
    it('matches by skillId too, and prefers an active goal over a completed one', async () => {
      goals.listMine.mockResolvedValue([goal({ _id: 'done', status: 'completed', skillId: 's1' }), goal({ _id: GOAL, skillId: 's1' })]);
      bookings.listCompleted.mockResolvedValue([{ bookingId: 'b9', status: 'completed', skillId: 's1' }]);
      await service.syncSessions({}, actor);
      expect(progressModel.findOneAndUpdate.mock.calls[0][0]).toEqual({ userId: 'alice', goalId: GOAL });
    });
    it('Bookings Service down -> the error is passed on (503), nothing is recorded', async () => {
      bookings.listCompleted.mockRejectedValue(new Error('down'));
      await expect(service.syncSessions({}, actor)).rejects.toThrow('down');
      expect(entryModel.create).not.toHaveBeenCalled();
    });
  });

  describe('read side', () => {
    it('getProgress returns zeros when nothing was recorded yet', async () => {
      progressModel.findOne.mockReturnValue(chain(null));
      expect(await service.getProgress(GOAL, actor)).toMatchObject({ percentage: 0, totalMilestones: 4, completedSessions: 0 });
    });
    it('stats: totals, average and a 7-day activity list', async () => {
      progressModel.find.mockReturnValue(chain([
        { percentage: 100, completedMilestoneIds: ['a', 'b'], completedSessions: 3, totalMinutes: 90, lastActivityAt: new Date('2026-12-01') },
        { percentage: 50, completedMilestoneIds: ['c'], completedSessions: 1, totalMinutes: 30, lastActivityAt: new Date('2026-12-10') },
      ]));
      const s = await service.stats('alice');
      expect(s).toMatchObject({ goalsTracked: 2, goalsCompleted: 1, averagePercentage: 75, milestonesCompleted: 3, sessionsCompleted: 4, totalMinutes: 120 });
      expect(s.lastActivityAt).toEqual(new Date('2026-12-10'));
      expect(s.last7Days).toHaveLength(7);
    });
    it('removeForGoal deletes progress + history and tells the open streams', async () => {
      expect(await service.removeForGoal(GOAL, 'alice')).toEqual({ deletedProgress: 1, deletedEntries: 2 });
      expect(published[0]).toMatchObject({ type: 'goal_removed', goalId: GOAL });
    });
  });
});
