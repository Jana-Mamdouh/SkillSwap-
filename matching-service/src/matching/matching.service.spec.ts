import { ServiceUnavailableException } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { SkillLite } from './matching.engine';

const sk = (ownerId: string, type: 'offered' | 'wanted', title: string): SkillLite => ({ _id: ownerId + title, ownerId, type, title, level: 'Beginner', categoryId: 'c1' });

describe('MatchingService', () => {
  let model: any;
  let skills: { listAll: jest.Mock };
  let service: MatchingService;
  beforeEach(() => {
    model = { bulkWrite: jest.fn(async () => ({})), deleteMany: jest.fn(async () => ({})), find: jest.fn() };
    skills = { listAll: jest.fn() };
    service = new MatchingService(model, skills as any);
  });

  it('computes matches from the Skills Service and saves a snapshot in matching_db', async () => {
    skills.listAll.mockResolvedValue([sk('me', 'wanted', 'Figma'), sk('bob', 'offered', 'Figma')]);
    const res = await service.myMatches('me');
    expect(res.stale).toBe(false);
    expect(res.matches).toHaveLength(1);
    expect(res.matches[0].partnerId).toBe('bob');
    expect(model.bulkWrite).toHaveBeenCalledTimes(1);
    expect(model.deleteMany).toHaveBeenCalledWith({ userId: 'me', partnerId: { $nin: ['bob'] } });
  });

  it('removes old snapshots when nothing matches any more', async () => {
    skills.listAll.mockResolvedValue([sk('me', 'wanted', 'Figma')]);
    await service.myMatches('me');
    expect(model.bulkWrite).not.toHaveBeenCalled();
    expect(model.deleteMany).toHaveBeenCalledWith({ userId: 'me', partnerId: { $nin: [] } });
  });

  it('a failing snapshot write never breaks the response', async () => {
    skills.listAll.mockResolvedValue([sk('me', 'wanted', 'Figma'), sk('bob', 'offered', 'Figma')]);
    model.bulkWrite.mockRejectedValue(new Error('db down'));
    await expect(service.myMatches('me')).resolves.toMatchObject({ total: 1 });
  });

  it('falls back to the last saved snapshot (stale=true) when the Skills Service is down', async () => {
    skills.listAll.mockRejectedValue(new ServiceUnavailableException());
    const when = new Date('2026-12-01T10:00:00Z');
    model.find.mockReturnValue({ sort: () => ({ lean: async () => [{ partnerId: 'bob', score: 70, isMutual: false, theyOffer: [{ offeredSkill: { categoryId: 'c1', level: 'Beginner', title: 'Figma' }, wantedSkill: { title: 'Figma' }, score: 70 }], iOffer: [], computedAt: when }] }) });
    const res = await service.myMatches('me');
    expect(res.stale).toBe(true);
    expect(res.computedAt).toBe(when.toISOString());
    expect(res.matches[0].partnerId).toBe('bob');
  });

  it('503 when the Skills Service is down and there is no snapshot', async () => {
    skills.listAll.mockRejectedValue(new ServiceUnavailableException());
    model.find.mockReturnValue({ sort: () => ({ lean: async () => [] }) });
    await expect(service.myMatches('me')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('suggested() = only strong matches (minScore 30) and a short list', async () => {
    skills.listAll.mockResolvedValue([sk('me', 'wanted', 'Figma'), sk('bob', 'offered', 'Figma')]);
    const res = await service.suggested('me', 3);
    expect(res.matches.every((m) => m.score >= 30)).toBe(true);
  });
});
