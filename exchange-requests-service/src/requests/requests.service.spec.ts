import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { RequestEvents } from './request-events.service';
import { RequestsService } from './requests.service';

const ID = '507f1f77bcf86cd799439011';
const lean = <T>(v: T) => ({ lean: async () => v });

describe('RequestsService', () => {
  let model: any;
  let skills: { getSkill: jest.Mock };
  let events: RequestEvents;
  let service: RequestsService;

  const skillOf = (ownerId: string, type = 'offered', title = 'Figma') => ({ _id: 'sk', ownerId, type, title, level: 'Beginner', categoryId: 'c' });

  beforeEach(() => {
    model = {
      create: jest.fn(async (d) => ({ toObject: () => ({ _id: ID, status: 'pending', ...d }) })),
      exists: jest.fn(async () => null),
      find: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    skills = { getSkill: jest.fn() };
    events = new RequestEvents();
    service = new RequestsService(model, skills as any, events);
  });

  describe('create', () => {
    it('receiver = owner of the requested skill (not taken from the body) and both users are notified', async () => {
      skills.getSkill.mockResolvedValue(skillOf('bob'));
      const spy = jest.spyOn(events, 'notify');
      const res: any = await service.create({ requestedSkillId: ID, message: 'hi' }, 'alice');
      expect(res).toMatchObject({ fromUserId: 'alice', toUserId: 'bob', requestedSkillTitle: 'Figma', status: 'pending' });
      expect(spy).toHaveBeenCalledWith('alice', 'bob');
    });
    it('cannot request from myself', async () => {
      skills.getSkill.mockResolvedValue(skillOf('alice'));
      await expect(service.create({ requestedSkillId: ID }, 'alice')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('can only request an OFFERED skill', async () => {
      skills.getSkill.mockResolvedValue(skillOf('bob', 'wanted'));
      await expect(service.create({ requestedSkillId: ID }, 'alice')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('the skill I give back must be mine and offered', async () => {
      skills.getSkill.mockResolvedValueOnce(skillOf('bob')).mockResolvedValueOnce(skillOf('carol'));
      await expect(service.create({ requestedSkillId: ID, offeredSkillId: ID }, 'alice')).rejects.toBeInstanceOf(ForbiddenException);
      skills.getSkill.mockResolvedValueOnce(skillOf('bob')).mockResolvedValueOnce(skillOf('alice', 'wanted'));
      await expect(service.create({ requestedSkillId: ID, offeredSkillId: ID }, 'alice')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('stores the title of the skill I give back', async () => {
      skills.getSkill.mockResolvedValueOnce(skillOf('bob')).mockResolvedValueOnce(skillOf('alice', 'offered', 'Python'));
      const res: any = await service.create({ requestedSkillId: ID, offeredSkillId: ID }, 'alice');
      expect(res.offeredSkillTitle).toBe('Python');
    });
    it('409 for a duplicate pending request', async () => {
      skills.getSkill.mockResolvedValue(skillOf('bob'));
      model.exists.mockResolvedValue({ _id: 'x' });
      await expect(service.create({ requestedSkillId: ID }, 'alice')).rejects.toBeInstanceOf(ConflictException);
      expect(model.create).not.toHaveBeenCalled();
    });
  });

  describe('accept / reject / cancel', () => {
    const pending = { _id: ID, fromUserId: 'alice', toUserId: 'bob', status: 'pending' };
    it('receiver accepts: atomic update on a PENDING request + both users notified', async () => {
      model.findById.mockReturnValue(lean(pending));
      model.findOneAndUpdate.mockReturnValue(lean({ ...pending, status: 'accepted' }));
      const spy = jest.spyOn(events, 'notify');
      const res: any = await service.accept(ID, 'bob');
      expect(res.status).toBe('accepted');
      expect(model.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: ID, status: 'pending' });
      expect(spy).toHaveBeenCalledWith('alice', 'bob');
    });
    it('only the receiver can accept / reject', async () => {
      model.findById.mockReturnValue(lean(pending));
      await expect(service.accept(ID, 'alice')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.reject(ID, 'carol')).rejects.toBeInstanceOf(ForbiddenException);
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });
    it('only the sender can cancel', async () => {
      model.findById.mockReturnValue(lean(pending));
      await expect(service.cancel(ID, 'bob')).rejects.toBeInstanceOf(ForbiddenException);
    });
    it('409 when the request is not pending any more', async () => {
      model.findById.mockReturnValue(lean({ ...pending, status: 'accepted' }));
      model.findOneAndUpdate.mockReturnValue(lean(null));
      await expect(service.reject(ID, 'bob')).rejects.toThrow('already accepted');
    });
    it('404 for an unknown request', async () => {
      model.findById.mockReturnValue(lean(null));
      await expect(service.accept(ID, 'bob')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('findOne: only the two users of the request can read it', async () => {
    model.findById.mockReturnValue(lean({ fromUserId: 'alice', toUserId: 'bob' }));
    await expect(service.findOne(ID, 'alice')).resolves.toBeTruthy();
    await expect(service.findOne(ID, 'mallory')).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe('HTTP long polling: waitForUpdates', () => {
    const changed = { _id: ID, fromUserId: 'alice', toUserId: 'bob', status: 'accepted', updatedAt: new Date() };
    const findReturns = (...results: any[][]) => {
      results.forEach((r) => model.find.mockReturnValueOnce({ sort: () => lean(r) }));
      model.find.mockReturnValue({ sort: () => lean(results[results.length - 1]) });
    };

    it('answers immediately when something already changed', async () => {
      findReturns([changed]);
      const res = await service.waitForUpdates('alice', new Date(0), 1000);
      expect(res).toMatchObject({ changed: true, requests: [changed] });
    });

    it('holds the request open and answers as soon as the other user responds (event wake-up)', async () => {
      findReturns([], [], [changed]);
      const started = Date.now();
      const pending = service.waitForUpdates('alice', new Date(), 5000);
      setTimeout(() => events.notify('alice', 'bob'), 50);
      const res = await pending;
      expect(res.changed).toBe(true);
      expect(Date.now() - started).toBeLessThan(2000); // answered by the event, not by the 5 s timeout
    });

    it('returns changed=false when the timeout ends', async () => {
      findReturns([]);
      const res = await service.waitForUpdates('alice', new Date(), 80);
      expect(res).toMatchObject({ changed: false, requests: [] });
    });

    it('stops waiting when the client disconnects and leaves no listener behind', async () => {
      findReturns([]);
      const abort = new AbortController();
      const pending = service.waitForUpdates('alice', new Date(), 10_000, abort.signal);
      setTimeout(() => abort.abort(), 30);
      const res = await pending;
      expect(res.changed).toBe(false);
      expect((events as any).emitter.listenerCount('alice')).toBe(0);
    });

    it('queries only my requests after `since`', async () => {
      findReturns([]);
      const since = new Date('2026-12-11T10:00:00Z');
      await service.waitForUpdates('alice', since, 0);
      expect(model.find.mock.calls[0][0]).toEqual({ $or: [{ fromUserId: 'alice' }, { toUserId: 'alice' }], updatedAt: { $gt: since } });
    });
  });
});
