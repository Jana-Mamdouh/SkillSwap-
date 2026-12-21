import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as http from 'http';
import * as jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import request from 'supertest';
import { AppModule } from '../app.module';
import { attachLiveChat } from '../gateway/live-chat.proxy';

const SECRET = 'test-secret';
const bearer = (payload: object, secret = SECRET) => `Bearer ${jwt.sign(payload, secret, { expiresIn: 60 })}`;

/** Person 4: authentication + error handling, against one fake service (DEV_BYPASS_AUTH=false, like in production). */
describe('API Gateway (authentication & error handling)', () => {
  let app: INestApplication;
  let upstream: http.Server;
  let seen: http.IncomingMessage | null = null;
  let streamClosed: Promise<void>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    let closed!: () => void;
    streamClosed = new Promise((r) => (closed = r));
    upstream = http.createServer((req, res) => {
      seen = req;
      if (req.url!.startsWith('/conversations/boom')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ statusCode: 400, message: ['title is too short'], error: 'Bad Request' }));
      }
      if (req.url!.startsWith('/messages/slow')) return; // never answers
      if (req.url!.startsWith('/progress/stream')) {
        res.on('close', closed);
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        return res.write('event: snapshot\ndata: {}\n\n');
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify({ success: true, data: { url: req.url } }));
    });
    upstream.on('upgrade', (req, socket) => {
      seen = req;
      socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    });
    await new Promise<void>((r) => upstream.listen(0, '127.0.0.1', r));
    const up = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
    const env: Record<string, string> = {
      JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false', PROXY_TIMEOUT_MS: '300', SKILLS_SERVICE_URL: 'http://127.0.0.1:1',
      CONVERSATIONS_SERVICE_URL: up, MESSAGES_SERVICE_URL: up, PROGRESS_SERVICE_URL: up, GOALS_SERVICE_URL: up, REQUESTS_SERVICE_URL: up,
    };
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService).useValue({ get: (k: string) => env[k] }).compile();
    app = mod.createNestApplication({ bodyParser: false });
    app.enableCors({ origin: ['http://localhost:3000'], credentials: true });
    attachLiveChat(app);
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => { upstream.closeAllConnections(); upstream.close(); await app.close(); });
  beforeEach(() => { seen = null; });

  it('public GET works without a token', async () => {
    await api().get('/api/conversations/public?limit=3').expect(200);
    expect(seen!.url).toBe('/conversations/public?limit=3');
    await api().get('/api/goals/popular').expect(200);
  });
  it.each(['/api/conversations', '/api/messages/unread-count', '/api/goals', '/api/requests/incoming', '/api/progress/me'])('protected GET %s without a token -> 401', async (path) => {
    const res = await api().get(path).expect(401);
    expect(res.body).toMatchObject({ success: false, statusCode: 401, error: 'Unauthorized', message: 'You must be logged in to do this', path });
    expect(seen).toBeNull();
  });
  it('POST without a token -> 401 and never reaches the service', async () => {
    await api().post('/api/messages').send({ a: 1 }).expect(401);
    expect(seen).toBeNull();
  });
  it('valid token -> forwarded, with x-user-id = sub (a faked one is replaced)', async () => {
    await api().get('/api/conversations').set('Authorization', bearer({ sub: 'alice' })).set('x-user-id', 'hacker').expect(200);
    expect(seen!.headers['x-user-id']).toBe('alice');
    expect(seen!.headers.authorization).toMatch(/^Bearer /);
  });
  it('a faked x-user-id without a token is removed', async () => {
    await api().get('/api/conversations/public').set('x-user-id', 'hacker').expect(200);
    expect(seen!.headers['x-user-id']).toBeUndefined();
  });
  it('expired / wrongly signed / incomplete tokens -> 401, also on public routes', async () => {
    const expired = `Bearer ${jwt.sign({ sub: 'a', exp: 1 }, SECRET)}`;
    expect((await api().get('/api/conversations/public').set('Authorization', expired).expect(401)).body.message).toMatch(/expired/);
    await api().get('/api/conversations').set('Authorization', bearer({ sub: 'a' }, 'wrong')).expect(401);
    await api().get('/api/conversations').set('Authorization', bearer({ name: 'x' })).expect(401);
    await api().get('/api/conversations').set('Authorization', 'Basic abc').expect(401);
  });
  it.each(['/api/conversations/abc/activity', '/api/conversations/abc/ACTIVITY/'])('internal route %s is not reachable from outside', async (path) => {
    await api().post(path).set('Authorization', bearer({ sub: 'a' })).expect(404);
    expect(seen).toBeNull();
  });

  it('SSE: token in the query string only for the progress stream; the stream is not buffered and ends with the browser', async () => {
    const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    const tok = bearer({ sub: 'alice' }).slice(7);
    await api().get(`/api/progress/me?access_token=${tok}`).expect(401);
    const abort = new AbortController();
    const res = await fetch(`${base}/api/progress/stream?access_token=${tok}`, { signal: abort.signal });
    expect(res.status).toBe(200);
    const first = await res.body!.getReader().read();
    expect(Buffer.from(first.value!).toString()).toContain('event: snapshot');
    abort.abort();
    await streamClosed;
  });

  it('service errors keep their message and get the common shape', async () => {
    const res = await api().get('/api/conversations/boom').expect(400);
    expect(res.body).toMatchObject({ success: false, statusCode: 400, error: 'Bad Request', message: ['title is too short'] });
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });
  it('service down -> 502, too slow -> 504, unknown route -> 404 (all in the common shape)', async () => {
    expect((await api().get('/api/skills').expect(502)).body).toMatchObject({ success: false, message: 'skills-service is unavailable' });
    expect((await api().get('/api/messages/slow').expect(504)).body.message).toMatch(/too long/);
    expect((await api().get('/api/nothing').expect(404)).body).toMatchObject({ success: false, error: 'Not Found' });
    expect((await api().get('/nothing').expect(404)).body).toMatchObject({ success: false, path: '/nothing' });
  });
  it('the CORS headers of the gateway replace those of the service', async () => {
    const res = await api().get('/api/conversations/public').set('Origin', 'http://localhost:3000').expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('forwards the live chat WebSocket upgrade to the Messages Service', async () => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const status = await new Promise((resolve, reject) => {
      const req = http.request({ port, host: '127.0.0.1', path: '/socket.io/?EIO=4&transport=websocket', headers: { Connection: 'Upgrade', Upgrade: 'websocket' } });
      req.on('upgrade', (res, socket) => { socket.destroy(); resolve(res.statusCode); }).on('error', reject).end();
    });
    expect(status).toBe(101);
    expect(seen!.url).toContain('/socket.io/');
  });
});
