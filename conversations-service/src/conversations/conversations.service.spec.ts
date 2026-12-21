import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConversationsService } from './conversations.service';

/** Business rules of the Conversations Service, with a mocked Mongo model and a mocked Exchange Requests client. */
describe('ConversationsService', () => {
  const REQ = '507f1f77bcf86cd799439011';
  let model: any;
  let requests: any;
  let svc: ConversationsService;
  const lean = (v: any) => ({ lean: () => Promise.resolve(v) });

  beforeEach(() => {
    model = {
      findOne: jest.fn(() => lean(null)),
      findById: jest.fn(() => lean(null)),
      findByIdAndUpdate: jest.fn((_id, update) => lean({ updated: update })),
      create: jest.fn(async (doc) => ({ toObject: () => ({ _id: 'new', ...doc }) })),
    };
    requests = { getRequest: jest.fn() };
    svc = new ConversationsService(model, requests);
  });

  describe('create from an exchange request (integration with Person 2)', () => {
    const accepted = { _id: REQ, fromUserId: 'alice', toUserId: 'bob', status: 'accepted', requestedSkillTitle: 'Guitar', offeredSkillTitle: 'Spanish' };

    it('creates a direct chat between the 2 users of an ACCEPTED request', async () => {
      requests.getRequest.mockResolvedValue(accepted);
      const { conversation, created } = await svc.create({ exchangeRequestId: REQ }, 'alice', { 'x-user-id': 'alice' });
      expect(created).toBe(true);
      expect(conversation).toMatchObject({ type: 'direct', participants: ['alice', 'bob'], exchangeRequestId: REQ, skillTitle: 'Guitar ⇄ Spanish' });
      expect(requests.getRequest).toHaveBeenCalledWith(REQ, { 'x-user-id': 'alice' }); // called with the caller's own credentials
    });
    it.each(['pending', 'rejected', 'cancelled'])('refuses a %s request (400)', async (status) => {
      requests.getRequest.mockResolvedValue({ ...accepted, status });
      await expect(svc.create({ exchangeRequestId: REQ }, 'alice', {})).rejects.toBeInstanceOf(BadRequestException);
      expect(model.create).not.toHaveBeenCalled();
    });
    it('refuses a user who is not part of the request (403)', async () => {
      requests.getRequest.mockResolvedValue(accepted);
      await expect(svc.create({ exchangeRequestId: REQ }, 'carol', {})).rejects.toBeInstanceOf(ForbiddenException);
    });
    it('returns the existing chat instead of a second one', async () => {
      model.findOne.mockReturnValue(lean({ _id: 'c1', participants: ['alice', 'bob'] }));
      const r = await svc.create({ exchangeRequestId: REQ }, 'bob', {});
      expect(r).toEqual({ conversation: { _id: 'c1', participants: ['alice', 'bob'] }, created: false });
      expect(requests.getRequest).not.toHaveBeenCalled();
    });
    it('race: duplicate-key error (both users at once) -> returns the chat that won', async () => {
      requests.getRequest.mockResolvedValue(accepted);
      model.findOne.mockReturnValueOnce(lean(null)).mockReturnValueOnce(lean({ _id: 'winner' }));
      model.create.mockRejectedValue({ code: 11000 });
      expect(await svc.create({ exchangeRequestId: REQ }, 'alice', {})).toEqual({ conversation: { _id: 'winner' }, created: false });
    });
  });

  it('group: creator is always a participant, duplicates removed', async () => {
    const { conversation } = await svc.create({ title: ' Python ', participantIds: ['bob', 'bob', 'alice'], isPublic: true }, 'alice', {});
    expect(conversation).toMatchObject({ type: 'group', title: 'Python', isPublic: true, participants: ['alice', 'bob'], createdBy: 'alice' });
  });

  describe('access to details', () => {
    it('public discussion: anyone, even anonymous', async () => {
      model.findById.mockReturnValue(lean({ isPublic: true, participants: ['a'] }));
      await expect(svc.findOne('id')).resolves.toBeTruthy();
    });
    it('private: anonymous -> 401, outsider -> 403, participant -> ok', async () => {
      model.findById.mockReturnValue(lean({ isPublic: false, participants: ['a', 'b'] }));
      await expect(svc.findOne('id')).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(svc.findOne('id', 'c')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.findOne('id', 'a')).resolves.toBeTruthy();
    });
  });

  describe('participants', () => {
    const group = { _id: 'g', type: 'group', createdBy: 'alice', participants: ['alice', 'bob'], isPublic: false };
    beforeEach(() => model.findById.mockReturnValue(lean(group)));

    it('only the creator adds people', async () => {
      await expect(svc.addParticipant('g', 'bob', 'dave')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.addParticipant('g', 'alice', 'dave')).resolves.toBeTruthy();
    });
    it('adding someone twice -> 409', async () => {
      await expect(svc.addParticipant('g', 'alice', 'bob')).rejects.toBeInstanceOf(ConflictException);
    });
    it('a member can leave; cannot remove others; the creator cannot be removed', async () => {
      await expect(svc.removeParticipant('g', 'bob', 'bob')).resolves.toBeTruthy();
      model.findById.mockReturnValue(lean({ ...group, participants: ['alice', 'bob', 'carol'] }));
      await expect(svc.removeParticipant('g', 'bob', 'carol')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.removeParticipant('g', 'alice', 'alice')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('direct chats cannot change participants', async () => {
      model.findById.mockReturnValue(lean({ ...group, type: 'direct' }));
      await expect(svc.addParticipant('g', 'alice', 'dave')).rejects.toBeInstanceOf(BadRequestException);
      await expect(svc.removeParticipant('g', 'alice', 'bob')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('only PUBLIC discussions can be joined', async () => {
      await expect(svc.join('g', 'zed')).rejects.toBeInstanceOf(ForbiddenException);
      model.findById.mockReturnValue(lean({ ...group, isPublic: true }));
      await expect(svc.join('g', 'zed')).resolves.toBeTruthy();
    });
  });

  it('archive is per user ($addToSet archivedBy) and needs participation', async () => {
    model.findById.mockReturnValue(lean({ participants: ['alice', 'bob'] }));
    await svc.archive('c', 'alice');
    expect(model.findByIdAndUpdate).toHaveBeenCalledWith('c', { $addToSet: { archivedBy: 'alice' } }, { new: true });
    await expect(svc.archive('c', 'carol')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('my list hides archived chats unless ?archived=true', () => {
    const find = jest.fn(() => ({ sort: () => ({ lean: () => [] }) }));
    model.find = find;
    svc.findMine('alice', {});
    expect(find).toHaveBeenLastCalledWith({ participants: 'alice', archivedBy: { $ne: 'alice' } });
    svc.findMine('alice', { archived: true });
    expect(find).toHaveBeenLastCalledWith({ participants: 'alice', archivedBy: 'alice' });
  });
});
