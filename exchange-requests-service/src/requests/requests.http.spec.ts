import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

/** HTTP-level test: real guard + pipes + interceptor + DTO validation, mocked service. */
describe('Exchange Requests HTTP layer', () => {
  let app: INestApplication;
  const svc = {
    create: jest.fn(async (d, u) => ({ ...d, fromUserId: u })),
    incoming: jest.fn(async () => []),
    outgoing: jest.fn(async () => []),
    accept: jest.fn(async () => ({ status: 'accepted' })),
    waitForUpdates: jest.fn(async (..._args: any[]) => ({ changed: false, requests: [], serverTime: 'x' })),
  };
  const SECRET = 'test-secret';
  const token = (sub: string) => jwt.sign({ sub }, SECRET);
  const ID = '507f1f77bcf86cd799439011';

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [RequestsController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: RequestsService, useValue: svc }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false' } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('every route needs a token (no public routes)', async () => {
    await request(app.getHttpServer()).get('/requests/incoming').expect(401);
    await request(app.getHttpServer()).get('/requests/outgoing').expect(401);
    await request(app.getHttpServer()).get('/requests/updates').expect(401);
    await request(app.getHttpServer()).post('/requests').send({ requestedSkillId: ID }).expect(401);
    await request(app.getHttpServer()).patch(`/requests/${ID}/accept`).expect(401);
  });
  it('invalid / expired token -> 401', async () => {
    await request(app.getHttpServer()).get('/requests/incoming').set('Authorization', 'Bearer nope').expect(401);
    const expired = jwt.sign({ sub: 'u' }, SECRET, { expiresIn: -10 });
    await request(app.getHttpServer()).get('/requests/incoming').set('Authorization', `Bearer ${expired}`).expect(401);
  });
  it('a token without `sub` is rejected', () => {
    return request(app.getHttpServer()).get('/requests/incoming').set('Authorization', `Bearer ${jwt.sign({ name: 'x' }, SECRET)}`).expect(401);
  });
  it('POST /requests: sender = token sub, response wrapped in {success,data}', async () => {
    const res = await request(app.getHttpServer()).post('/requests').set('Authorization', `Bearer ${token('alice')}`).send({ requestedSkillId: ID, message: 'hi' }).expect(201);
    expect(res.body).toMatchObject({ success: true, data: { fromUserId: 'alice' } });
  });
  it('POST /requests validates the body (bad id, unknown field, too-long message)', async () => {
    const auth = { Authorization: `Bearer ${token('alice')}` };
    await request(app.getHttpServer()).post('/requests').set(auth).send({ requestedSkillId: 'nope' }).expect(400);
    await request(app.getHttpServer()).post('/requests').set(auth).send({ requestedSkillId: ID, toUserId: 'hacker' }).expect(400); // receiver can NOT be chosen by the client
    await request(app.getHttpServer()).post('/requests').set(auth).send({ requestedSkillId: ID, message: 'x'.repeat(501) }).expect(400);
  });
  it('GET /requests/incoming?status= is validated', async () => {
    const auth = { Authorization: `Bearer ${token('bob')}` };
    await request(app.getHttpServer()).get('/requests/incoming?status=pending').set(auth).expect(200);
    await request(app.getHttpServer()).get('/requests/incoming?status=weird').set(auth).expect(400);
  });
  it('PATCH /requests/not-an-id/accept -> 400 (ParseObjectIdPipe)', () => {
    return request(app.getHttpServer()).patch('/requests/not-an-id/accept').set('Authorization', `Bearer ${token('bob')}`).expect(400);
  });
  it('GET /requests/updates is routed to long polling (not to :id) and validates its query', async () => {
    const auth = { Authorization: `Bearer ${token('alice')}` };
    const res = await request(app.getHttpServer()).get('/requests/updates?since=2026-12-11T10:00:00.000Z&timeout=100').set(auth).expect(200);
    expect(res.body.data).toMatchObject({ changed: false });
    expect(svc.waitForUpdates.mock.calls[0][0]).toBe('alice');
    expect(svc.waitForUpdates.mock.calls[0][2]).toBe(100);
    await request(app.getHttpServer()).get('/requests/updates?timeout=999999').set(auth).expect(400);
    await request(app.getHttpServer()).get('/requests/updates?since=yesterday').set(auth).expect(400);
  });
});
