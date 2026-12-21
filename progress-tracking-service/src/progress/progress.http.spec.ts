import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import { firstValueFrom, take, toArray } from 'rxjs';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ProgressEvents } from './progress-events.service';
import { ProgressController } from './progress.controller';
import { ProgressService } from './progress.service';

/** HTTP-level test: real guard + pipes + interceptor + DTO validation + SSE, mocked service. */
describe('Progress Tracking HTTP layer', () => {
  let app: INestApplication;
  const events = new ProgressEvents();
  const svc = {
    me: jest.fn(async () => []),
    stats: jest.fn(async () => ({ goalsTracked: 0 })),
    snapshot: jest.fn(async () => ({ progress: [], stats: { goalsTracked: 0 } })),
    recordProgress: jest.fn(async () => ({})),
    setPercentage: jest.fn(async () => ({})),
    completeMilestone: jest.fn(async () => ({})),
    recordSession: jest.fn(async () => ({})),
    syncSessions: jest.fn(async () => ({ recorded: 0 })),
    history: jest.fn(async () => []),
    removeForGoal: jest.fn(async () => ({})),
  };
  const SECRET = 'test-secret';
  const token = (sub: string) => jwt.sign({ sub }, SECRET);
  const auth = { Authorization: `Bearer ${token('alice')}` };
  const ID = '507f1f77bcf86cd799439011';

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [ProgressController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: ProgressService, useValue: svc }, { provide: ProgressEvents, useValue: events }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false' } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('every route needs a token (no public routes)', async () => {
    const http = () => request(app.getHttpServer());
    await http().get('/progress/me').expect(401);
    await http().get('/progress/stats').expect(401);
    await http().get('/progress/stream').expect(401);
    await http().get(`/progress/goals/${ID}/history`).expect(401);
    await http().post(`/progress/goals/${ID}/sessions`).send({}).expect(401);
    await http().post('/progress/sessions/sync').send({}).expect(401);
    await http().delete(`/progress/goals/${ID}`).expect(401);
  });
  it('invalid / expired / sub-less token -> 401', async () => {
    const get = (t: string) => request(app.getHttpServer()).get('/progress/me').set('Authorization', `Bearer ${t}`);
    await get('nope').expect(401);
    await get(jwt.sign({ sub: 'u' }, SECRET, { expiresIn: -10 })).expect(401);
    await get(jwt.sign({ name: 'x' }, SECRET)).expect(401);
  });
  it('GET /progress/me and /stats are wrapped in {success,data}', async () => {
    const res = await request(app.getHttpServer()).get('/progress/stats').set(auth).expect(200);
    expect(res.body).toEqual({ success: true, data: { goalsTracked: 0 } });
  });
  it('POST entries validates the body', async () => {
    const post = (b: any) => request(app.getHttpServer()).post(`/progress/goals/${ID}/entries`).set(auth).send(b);
    await post({}).expect(400);
    await post({ note: '' }).expect(400);
    await post({ note: 'ok', minutes: 0 }).expect(400);
    await post({ note: 'ok', minutes: 5000 }).expect(400);
    await post({ note: 'ok', userId: 'hacker' }).expect(400);
    await post({ note: 'ok', minutes: 30 }).expect(201);
  });
  it('PATCH percentage accepts 0-100 only', async () => {
    const patch = (b: any) => request(app.getHttpServer()).patch(`/progress/goals/${ID}/percentage`).set(auth).send(b);
    await patch({ percentage: 101 }).expect(400);
    await patch({ percentage: -1 }).expect(400);
    await patch({ percentage: 'half' }).expect(400);
    await patch({ percentage: 55 }).expect(200);
    expect(svc.setPercentage).toHaveBeenLastCalledWith(ID, { percentage: 55 }, expect.objectContaining({ userId: 'alice' }));
  });
  it('ids in the path are checked by ParseObjectIdPipe', async () => {
    await request(app.getHttpServer()).get('/progress/goals/nope/history').set(auth).expect(400);
    await request(app.getHttpServer()).post(`/progress/goals/${ID}/milestones/nope/complete`).set(auth).expect(400);
    await request(app.getHttpServer()).post(`/progress/goals/${ID}/milestones/${ID}/complete`).set(auth).expect(201);
  });
  it('history query is validated', async () => {
    await request(app.getHttpServer()).get(`/progress/goals/${ID}/history?type=session&limit=10`).set(auth).expect(200);
    await request(app.getHttpServer()).get(`/progress/goals/${ID}/history?type=weird`).set(auth).expect(400);
    await request(app.getHttpServer()).get(`/progress/goals/${ID}/history?limit=1000`).set(auth).expect(400);
  });
  it('sessions/sync accepts an optional goalId (must be an ObjectId)', async () => {
    await request(app.getHttpServer()).post('/progress/sessions/sync').set(auth).send({}).expect(201);
    await request(app.getHttpServer()).post('/progress/sessions/sync').set(auth).send({ goalId: 'x' }).expect(400);
  });
  it('the identity headers are forwarded to the service (for the calls to the other services)', async () => {
    await request(app.getHttpServer()).post(`/progress/goals/${ID}/sessions`).set(auth).send({ minutes: 20 }).expect(201);
    expect(svc.recordSession).toHaveBeenLastCalledWith(ID, { minutes: 20 }, { userId: 'alice', headers: { authorization: auth.Authorization } });
  });

  describe('SSE stream', () => {
    const fakeReq = (sub: string) => ({ user: { sub } }) as any;
    it('the interceptor does NOT wrap the stream in {success,data}', async () => {
      const controller = app.get(ProgressController);
      const stream = await controller.stream(fakeReq('alice'));
      const first = await firstValueFrom(stream);
      expect(first).toMatchObject({ type: 'snapshot' });
    });
    it('sends a snapshot first, then the changes of THIS user only', async () => {
      const controller = app.get(ProgressController);
      const stream = await controller.stream(fakeReq('alice'));
      const got = firstValueFrom(stream.pipe(take(3), toArray()));
      events.publish('bob', { type: 'percentage_updated', goalId: ID, progress: { percentage: 99 }, stats: {}, at: 'x' }); // other user: must not arrive
      events.publish('alice', { type: 'milestone_completed', goalId: ID, progress: { percentage: 25 }, stats: {}, at: 'x' });
      events.publish('alice', { type: 'percentage_updated', goalId: ID, progress: { percentage: 50 }, stats: {}, at: 'y' });
      const list = await got;
      expect(list.map((e) => e.type)).toEqual(['snapshot', 'progress', 'progress']);
      expect((list[1].data as any).progress.percentage).toBe(25);
      expect((list[2].data as any).progress.percentage).toBe(50);
    });
  });
});
