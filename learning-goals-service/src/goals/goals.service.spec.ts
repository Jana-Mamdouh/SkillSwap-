import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GoalsService, assertNotPast } from './goals.service';

const ID = '507f1f77bcf86cd799439011';
const future = () => new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const goalDoc = (over: any = {}) => {
  const milestones: any = [];
  milestones.id = (mid: string) => milestones.find((m: any) => String(m._id) === mid);
  const doc: any = { ownerId: 'alice', title: 'Learn Python', milestones, save: jest.fn(async () => doc), toObject: () => ({ ...doc }), deleteOne: jest.fn(async () => undefined), set: jest.fn((v) => Object.assign(doc, v)), ...over };
  return doc;
};

describe('GoalsService', () => {
  let model: any;
  let progress: { deleteProgressOfGoal: jest.Mock };
  let service: GoalsService;

  beforeEach(() => {
    model = { create: jest.fn(async (d) => ({ toObject: () => ({ _id: ID, status: 'active', ...d }) })), findById: jest.fn(), find: jest.fn(), aggregate: jest.fn(async () => []) };
    progress = { deleteProgressOfGoal: jest.fn(async () => undefined) };
    service = new GoalsService(model, progress as any);
  });

  describe('assertNotPast', () => {
    it('accepts today and the future', () => {
      expect(assertNotPast(new Date().toISOString())).toBeInstanceOf(Date);
      expect(assertNotPast(future())).toBeInstanceOf(Date);
    });
    it('rejects the past', () => expect(() => assertNotPast('2020-01-01')).toThrow(BadRequestException));
  });

  describe('create', () => {
    it('owner comes from the token, milestones get an order, the date becomes a Date', async () => {
      const res: any = await service.create({ title: 'Learn Python', skillTitle: 'Python', targetDate: future(), milestones: [{ title: 'Basics' }, { title: 'OOP' }] }, 'alice');
      expect(res.ownerId).toBe('alice');
      expect(res.milestones).toEqual([{ title: 'Basics', order: 0 }, { title: 'OOP', order: 1 }]);
      expect(res.targetDate).toBeInstanceOf(Date);
    });
    it('rejects a target date in the past', async () => {
      await expect(service.create({ title: 'Learn Python', skillTitle: 'Python', targetDate: '2020-01-01' }, 'alice')).rejects.toBeInstanceOf(BadRequestException);
      expect(model.create).not.toHaveBeenCalled();
    });
  });

  describe('ownership', () => {
    it('404 for an unknown goal, 403 for somebody else\'s goal', async () => {
      model.findById.mockResolvedValue(null);
      await expect(service.findOne(ID, 'alice')).rejects.toBeInstanceOf(NotFoundException);
      model.findById.mockResolvedValue(goalDoc({ ownerId: 'bob' }));
      await expect(service.findOne(ID, 'alice')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.remove(ID, 'alice', {})).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('target date', () => {
    it('sets a date and removes it with null', async () => {
      const doc = goalDoc();
      model.findById.mockResolvedValue(doc);
      await service.setTargetDate(ID, { targetDate: future() }, 'alice');
      expect(doc.targetDate).toBeInstanceOf(Date);
      await service.setTargetDate(ID, { targetDate: null }, 'alice');
      expect(doc.targetDate).toBeUndefined();
    });
  });

  describe('milestones', () => {
    it('add: the new milestone goes last', async () => {
      const doc = goalDoc();
      doc.milestones.push({ _id: 'a', title: 'one', order: 0 }, { _id: 'b', title: 'two', order: 1 });
      doc.milestones.push = jest.fn((m: any) => Array.prototype.push.call(doc.milestones, m));
      model.findById.mockResolvedValue(doc);
      await service.addMilestone(ID, { title: 'three' }, 'alice');
      expect(doc.milestones.push).toHaveBeenCalledWith({ title: 'three', order: 2 });
    });
    it('update / delete of an unknown milestone -> 404', async () => {
      model.findById.mockResolvedValue(goalDoc());
      await expect(service.updateMilestone(ID, ID, { title: 'x' }, 'alice')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.removeMilestone(ID, ID, 'alice')).rejects.toBeInstanceOf(NotFoundException);
    });
    it('a goal can have at most 30 milestones', async () => {
      const doc = goalDoc();
      for (let i = 0; i < 30; i++) Array.prototype.push.call(doc.milestones, { _id: String(i), title: 't', order: i });
      model.findById.mockResolvedValue(doc);
      await expect(service.addMilestone(ID, { title: 'one too many' }, 'alice')).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('remove', () => {
    it('deletes the goal and asks the Progress Service to delete its progress', async () => {
      const doc = goalDoc();
      model.findById.mockResolvedValue(doc);
      await expect(service.remove(ID, 'alice', { authorization: 'Bearer t' })).resolves.toEqual({ deleted: true, _id: ID });
      expect(doc.deleteOne).toHaveBeenCalled();
      expect(progress.deleteProgressOfGoal).toHaveBeenCalledWith(ID, { authorization: 'Bearer t' });
    });
  });

  describe('popular', () => {
    it('groups by skill (case-insensitive) and uses the limit', async () => {
      await service.popular(5);
      const pipeline = model.aggregate.mock.calls[0][0];
      expect(pipeline[0].$group._id).toEqual({ $toLower: '$skillTitle' });
      expect(pipeline.at(-1)).toEqual({ $limit: 5 });
    });
  });
});
