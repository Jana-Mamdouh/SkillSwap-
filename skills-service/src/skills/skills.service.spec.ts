import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { SkillsService } from './skills.service';

const chain = (result: any) => ({ sort: () => ({ limit: () => ({ lean: async () => result }), lean: async () => result }), lean: async () => result });

describe('SkillsService', () => {
  let model: any;
  let service: SkillsService;
  beforeEach(() => {
    model = { create: jest.fn(async (d) => d), find: jest.fn(), findById: jest.fn(), findByIdAndUpdate: jest.fn(), findByIdAndDelete: jest.fn(), countDocuments: jest.fn() };
    service = new SkillsService(model);
  });

  it('create() stores the ownerId from the token, not from the body', async () => {
    const res: any = await service.create({ title: 'Python', description: 'd', categoryId: 'c', level: 'Beginner', type: 'offered' }, 'u1');
    expect(res.ownerId).toBe('u1');
  });

  it('findAll() builds a case-insensitive regex search + filters', async () => {
    model.find.mockReturnValue(chain([]));
    await service.findAll({ q: 'py.th', level: 'Advanced', type: 'offered' });
    const filter = model.find.mock.calls[0][0];
    expect(filter.level).toBe('Advanced');
    expect(filter.type).toBe('offered');
    expect(filter.$or[0].title.test('PY.TH')).toBe(true);
    expect(filter.$or[0].title.test('pyxth')).toBe(false); // regex chars are escaped
  });

  it('findOne() throws 404 when missing', async () => {
    model.findById.mockReturnValue({ lean: async () => null });
    await expect(service.findOne('507f1f77bcf86cd799439011')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('update() / remove() forbid non-owners', async () => {
    model.findById.mockReturnValue({ lean: async () => ({ ownerId: 'owner' }) });
    await expect(service.update('507f1f77bcf86cd799439011', { title: 'x' }, 'other')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.remove('507f1f77bcf86cd799439011', 'other')).rejects.toBeInstanceOf(ForbiddenException);
    expect(model.findByIdAndDelete).not.toHaveBeenCalled();
  });

  it('remove() deletes for the owner', async () => {
    model.findById.mockReturnValue({ lean: async () => ({ ownerId: 'owner' }) });
    await expect(service.remove('507f1f77bcf86cd799439011', 'owner')).resolves.toEqual({ message: 'Skill deleted successfully' });
  });

  it('recent() queries createdAt > since', async () => {
    model.find.mockReturnValue(chain([]));
    await service.recent('2026-01-01T00:00:00.000Z');
    expect(model.find.mock.calls[0][0].createdAt.$gt).toEqual(new Date('2026-01-01T00:00:00.000Z'));
  });
});
