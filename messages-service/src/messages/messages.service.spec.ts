import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MessagesService } from './messages.service';

/** Business rules of the Messages Service, with a mocked Mongo model and a mocked Conversations client. */
describe('MessagesService', () => {
  let model: any;
  let conversations: any;
  let svc: MessagesService;
  const lean = (v: any) => ({ lean: () => Promise.resolve(v) });
  const auth = (userId: string) => ({ userId, headers: { 'x-user-id': userId } });

  beforeEach(() => {
    model = {
      create: jest.fn(async (doc) => ({ toObject: () => ({ _id: 'm1', createdAt: new Date('2026-01-01'), ...doc }) })),
      findById: jest.fn(() => lean(null)),
      findByIdAndUpdate: jest.fn((_id, update) => lean({ _id, conversationId: 'c', senderId: 'alice', recipients: ['bob'], readBy: ['alice', 'bob'], ...update })),
      updateMany: jest.fn(async () => ({ modifiedCount: 3 })),
      aggregate: jest.fn(async () => [{ _id: 'c1', count: 2 }, { _id: 'c2', count: 5 }]),
    };
    conversations = {
      assertParticipant: jest.fn(async () => ({ participants: ['alice', 'bob', 'carol'] })),
      assertCanRead: jest.fn(async () => ({})),
      recordActivity: jest.fn(),
    };
    svc = new MessagesService(model, conversations);
  });

  it('send: checks participation, recipients = the others, sender has read it, updates the conversation preview', async () => {
    const { message, participants } = await svc.send('c1', '  hello  ', auth('alice'));
    expect(conversations.assertParticipant).toHaveBeenCalledWith('c1', 'alice', { 'x-user-id': 'alice' });
    expect(model.create).toHaveBeenCalledWith({ conversationId: 'c1', senderId: 'alice', content: 'hello', recipients: ['bob', 'carol'], readBy: ['alice'] });
    expect(message).toMatchObject({ _id: 'm1', content: 'hello', deleted: false });
    expect(participants).toEqual(['alice', 'bob', 'carol']);
    expect(conversations.recordActivity).toHaveBeenCalledWith('c1', expect.objectContaining({ messageId: 'm1', senderId: 'alice', text: 'hello' }));
  });

  it('send: a non-participant is refused and nothing is saved', async () => {
    conversations.assertParticipant.mockRejectedValue(new ForbiddenException());
    await expect(svc.send('c1', 'hi', auth('zed'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('history: oldest first, hasMore when there is another page', async () => {
    const docs = [3, 2, 1].map((n) => ({ _id: `m${n}`, conversationId: 'c', senderId: 'a', content: `#${n}`, createdAt: n }));
    model.find = jest.fn(() => ({ sort: () => ({ limit: (l: number) => lean(docs.slice(0, l)) }) }));
    const page = await svc.history('c', auth('a'), undefined, 2);
    expect(page.messages.map((m) => m.content)).toEqual(['#2', '#3']);
    expect(page.hasMore).toBe(true);
  });

  it('delete: only the sender; the text is erased (soft delete)', async () => {
    model.findById.mockReturnValue(lean({ _id: 'm', senderId: 'alice', deleted: false }));
    await expect(svc.remove('m', 'bob')).rejects.toBeInstanceOf(ForbiddenException);
    const deleted = await svc.remove('m', 'alice');
    expect(model.findByIdAndUpdate).toHaveBeenCalledWith('m', expect.objectContaining({ deleted: true, content: '' }), { new: true });
    expect(deleted).toMatchObject({ deleted: true, content: '' });
  });

  it('delete / read an unknown message -> 404', async () => {
    await expect(svc.remove('x', 'a')).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.markRead('x', 'a')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mark read: only sender or recipients', async () => {
    model.findById.mockReturnValue(lean({ _id: 'm', senderId: 'alice', recipients: ['bob'] }));
    await expect(svc.markRead('m', 'carol')).rejects.toBeInstanceOf(ForbiddenException);
    await svc.markRead('m', 'bob');
    expect(model.findByIdAndUpdate).toHaveBeenCalledWith('m', { $addToSet: { readBy: 'bob' } }, { new: true });
  });

  it('mark conversation read: only messages sent to me that I have not read', async () => {
    const r = await svc.markConversationRead('c', 'bob');
    expect(model.updateMany).toHaveBeenCalledWith({ conversationId: 'c', recipients: 'bob', readBy: { $ne: 'bob' } }, { $addToSet: { readBy: 'bob' } });
    expect(r).toMatchObject({ conversationId: 'c', userId: 'bob', updated: 3 });
  });

  it('unread count: sent to me, not read by me, not deleted — total + per conversation', async () => {
    expect(await svc.unreadCount('bob')).toEqual({ total: 7, byConversation: { c1: 2, c2: 5 } });
    expect(model.aggregate.mock.calls[0][0][0]).toEqual({ $match: { recipients: 'bob', readBy: { $ne: 'bob' }, deleted: false } });
  });
});
