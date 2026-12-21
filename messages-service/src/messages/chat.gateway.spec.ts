import { ForbiddenException } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';

/** WebSocket event handlers: validation, error acks, room broadcasts. */
describe('ChatGateway', () => {
  const ID = '507f1f77bcf86cd799439011';
  let gw: ChatGateway;
  let messages: any;
  let conversations: any;
  let emitted: Array<[string, string, any]>;
  const socket = (userId = 'alice', rooms: string[] = []) => ({ data: { userId, headers: { 'x-user-id': userId } }, rooms: new Set(rooms), join: jest.fn(), leave: jest.fn(), to: jest.fn((room: string) => ({ emit: (e: string, p: any) => emitted.push([room, e, p]) })) }) as any;

  beforeEach(() => {
    emitted = [];
    messages = {
      isValidId: (v: any) => typeof v === 'string' && /^[a-f0-9]{24}$/.test(v),
      send: jest.fn(async (conversationId: string, content: string) => ({ message: { _id: 'm', conversationId, senderId: 'alice', content, recipients: ['bob'] }, participants: ['alice', 'bob'] })),
    };
    conversations = { assertCanRead: jest.fn(async () => ({})) };
    gw = new ChatGateway(messages, conversations, { get: () => 'true' } as any);
    gw.server = { to: (room: string) => ({ emit: (e: string, p: any) => emitted.push([room, e, p]) }) } as any;
  });

  it('message:send -> saved, broadcast to the room + unread:changed to the other user', async () => {
    const ack = await gw.send(socket(), { conversationId: ID, content: '  hi  ' });
    expect(ack).toMatchObject({ ok: true, message: { content: 'hi' } });
    expect(emitted).toEqual([
      [`conv:${ID}`, 'message:new', expect.objectContaining({ _id: 'm' })],
      ['user:bob', 'unread:changed', { conversationId: ID }],
    ]);
  });
  it('message:send validation errors come back as an ack, never a crash', async () => {
    expect(await gw.send(socket(), { conversationId: ID, content: '   ' })).toMatchObject({ ok: false, status: 400 });
    expect(await gw.send(socket(), { conversationId: 'bad', content: 'x' })).toMatchObject({ ok: false, status: 400 });
    expect(await gw.send(socket(), { conversationId: ID, content: 'x'.repeat(2001) })).toMatchObject({ ok: false, status: 400 });
    expect(await gw.send(socket(), { conversationId: ID, content: 'x', senderId: 'hacker' })).toMatchObject({ ok: false, status: 400 });
    expect(messages.send).not.toHaveBeenCalled();
  });
  it('service errors -> { ok:false, status }; unexpected errors -> 500 without details', async () => {
    messages.send.mockRejectedValueOnce(new ForbiddenException('nope'));
    expect(await gw.send(socket(), { conversationId: ID, content: 'x' })).toEqual({ ok: false, status: 403, error: 'nope' });
    messages.send.mockRejectedValueOnce(new Error('db exploded'));
    expect(await gw.send(socket(), { conversationId: ID, content: 'x' })).toEqual({ ok: false, status: 500, error: 'Internal server error' });
  });
  it('conversation:join checks read access before joining the room', async () => {
    const s = socket();
    expect(await gw.join(s, { conversationId: ID })).toMatchObject({ ok: true });
    expect(s.join).toHaveBeenCalledWith(`conv:${ID}`);
    conversations.assertCanRead.mockRejectedValueOnce(new ForbiddenException('not yours'));
    const s2 = socket('zed');
    expect(await gw.join(s2, { conversationId: ID })).toMatchObject({ ok: false, status: 403 });
    expect(s2.join).not.toHaveBeenCalled();
  });
  it('typing is only relayed by sockets that joined the room', () => {
    expect(gw.typing(socket('zed'), { conversationId: ID, isTyping: true })).toMatchObject({ ok: false });
    gw.typing(socket('alice', [`conv:${ID}`]), { conversationId: ID, isTyping: true });
    expect(emitted).toEqual([[`conv:${ID}`, 'typing', { conversationId: ID, userId: 'alice', isTyping: true }]]);
  });
});
