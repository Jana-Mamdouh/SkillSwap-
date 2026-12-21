import { ConversationsClient } from './conversations-client.service';

describe('ConversationsClient (retry)', () => {
  const answer = () => new Response(JSON.stringify({ success: true, data: { _id: 'c1', type: 'direct', isPublic: false, participants: ['alice', 'bob'] } }), { status: 200 });
  const client = () => new ConversationsClient({ get: () => 'http://conversations' } as any);
  let fetchMock: jest.SpyInstance;
  beforeEach(() => { fetchMock = jest.spyOn(global, 'fetch'); });
  afterEach(() => fetchMock.mockRestore());

  it('one slow / failed answer is retried', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(answer());
    await expect(client().get('c1')).resolves.toMatchObject({ participants: ['alice', 'bob'] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('two failures -> 503', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    await expect(client().get('c1')).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('an answer such as 403 is not repeated', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403 }));
    await expect(client().get('c1')).rejects.toMatchObject({ status: 403 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
