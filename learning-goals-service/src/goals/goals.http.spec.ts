import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { GoalsController } from './goals.controller';
import { GoalsService } from './goals.service';

/** HTTP-level test: real guard + pipes + interceptor + DTO validation, mocked service. */
describe('Learning Goals HTTP layer', () => {
  let app: INestApplication;
  const svc = {
    create: jest.fn(async (d, u) => ({ ...d, ownerId: u })),
    findMine: jest.fn(async () => []),
    findOne: jest.fn(async () => ({ title: 'x' })),
    popular: jest.fn(async () => [{ skillTitle: 'Python', learners: 3 }]),
    setTargetDate: jest.fn(async () => ({})),
    remove: jest.fn(async () => ({ deleted: true })),
  };
  const SECRET = 'test-secret';
  const token = (sub: string) => jwt.sign({ sub }, SECRET);
  const auth = { Authorization: `Bearer ${token('alice')}` };
  const ID = '507f1f77bcf86cd799439011';
  const goal = { title: 'Learn Python', skillTitle: 'Python' };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [GoalsController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: GoalsService, useValue: svc }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false' } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('private routes need a token; only /goals/popular is public', async () => {
    await request(app.getHttpServer()).get('/goals').expect(401);
    await request(app.getHttpServer()).post('/goals').send(goal).expect(401);
    await request(app.getHttpServer()).get(`/goals/${ID}`).expect(401);
    await request(app.getHttpServer()).delete(`/goals/${ID}`).expect(401);
    const res = await request(app.getHttpServer()).get('/goals/popular').expect(200);
    expect(res.body).toEqual({ success: true, data: [{ skillTitle: 'Python', learners: 3 }] });
  });
  it('invalid / expired / sub-less token -> 401', async () => {
    await request(app.getHttpServer()).get('/goals').set('Authorization', 'Bearer nope').expect(401);
    await request(app.getHttpServer()).get('/goals').set('Authorization', `Bearer ${jwt.sign({ sub: 'u' }, SECRET, { expiresIn: -10 })}`).expect(401);
    await request(app.getHttpServer()).get('/goals').set('Authorization', `Bearer ${jwt.sign({ name: 'x' }, SECRET)}`).expect(401);
  });
  it('the token can also come as ?access_token= (needed by EventSource)', () => {
    return request(app.getHttpServer()).get(`/goals/${ID}?access_token=${token('alice')}`).expect(200);
  });
  it('POST /goals: owner = token sub, wrapped in {success,data}', async () => {
    const res = await request(app.getHttpServer()).post('/goals').set(auth).send(goal).expect(201);
    expect(res.body).toMatchObject({ success: true, data: { ownerId: 'alice', title: 'Learn Python' } });
  });
  it('POST /goals validates the body', async () => {
    const post = (b: any) => request(app.getHttpServer()).post('/goals').set(auth).send(b);
    await post({ skillTitle: 'Python' }).expect(400); // no title
    await post({ title: 'ab', skillTitle: 'Python' }).expect(400); // too short
    await post({ ...goal, targetDate: 'tomorrow' }).expect(400);
    await post({ ...goal, ownerId: 'hacker' }).expect(400); // the owner can NOT be chosen by the client
    await post({ ...goal, skillId: 'nope' }).expect(400);
    await post({ ...goal, milestones: [{ title: '' }] }).expect(400);
    await post({ ...goal, milestones: [{ title: 'ok' }], targetDate: '2030-01-01' }).expect(201);
  });
  it('GET /goals?status= is validated', async () => {
    await request(app.getHttpServer()).get('/goals?status=paused').set(auth).expect(200);
    await request(app.getHttpServer()).get('/goals?status=weird').set(auth).expect(400);
  });
  it('/goals/popular is routed before /goals/:id and validates the limit', async () => {
    await request(app.getHttpServer()).get('/goals/popular?limit=3').expect(200);
    expect(svc.popular).toHaveBeenLastCalledWith(3);
    await request(app.getHttpServer()).get('/goals/popular?limit=500').expect(400);
  });
  it('PATCH target-date accepts a date or null, rejects garbage', async () => {
    const patch = (b: any) => request(app.getHttpServer()).patch(`/goals/${ID}/target-date`).set(auth).send(b);
    await patch({ targetDate: '2030-01-01' }).expect(200);
    await patch({ targetDate: null }).expect(200);
    await patch({ targetDate: 'soon' }).expect(400);
  });
  it('ids in the path are checked by ParseObjectIdPipe', async () => {
    await request(app.getHttpServer()).get('/goals/not-an-id').set(auth).expect(400);
    await request(app.getHttpServer()).delete(`/goals/${ID}/milestones/not-an-id`).set(auth).expect(400);
  });
  it('DELETE forwards the caller identity to the service', async () => {
    await request(app.getHttpServer()).delete(`/goals/${ID}`).set(auth).expect(200);
    expect(svc.remove).toHaveBeenLastCalledWith(ID, 'alice', { authorization: auth.Authorization });
  });
});
