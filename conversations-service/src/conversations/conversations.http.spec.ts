import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';

/** HTTP layer: real guard (JWT mode) + validation + interceptor + exception filter, mocked service. */
describe('Conversations HTTP layer', () => {
  let app: INestApplication;
  const SECRET = 'test-secret';
  const KEY = 'internal-key';
  const svc = {
    create: jest.fn(async () => ({ conversation: { _id: 'c1' }, created: true })),
    findMine: jest.fn(async () => []),
    findPublic: jest.fn(async () => [{ _id: 'p' }]),
    findOne: jest.fn(async (_id: string, user?: string) => ({ _id: 'c1', user })),
    recordActivity: jest.fn(async () => ({ ok: true })),
  };
  const auth = (sub: string) => ({ Authorization: `Bearer ${jwt.sign({ sub }, SECRET)}` });
  const ID = '507f1f77bcf86cd799439011';

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [ConversationsController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: ConversationsService, useValue: svc },
        { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false', INTERNAL_API_KEY: KEY } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });
  afterAll(() => app.close());

  it('my list needs a token; errors use the shared error shape', async () => {
    const res = await request(app.getHttpServer()).get('/conversations').expect(401);
    expect(res.body).toMatchObject({ success: false, statusCode: 401, message: 'Missing Bearer token', path: '/conversations' });
  });
  it('public list works without a token', async () => {
    const res = await request(app.getHttpServer()).get('/conversations/public').expect(200);
    expect(res.body).toEqual({ success: true, data: [{ _id: 'p' }] });
  });
  it('details: optional token (public chats) — the user id is passed when present', async () => {
    const res = await request(app.getHttpServer()).get(`/conversations/${ID}`).set(auth('alice')).expect(200);
    expect(res.body.data.user).toBe('alice');
    await request(app.getHttpServer()).get('/conversations/not-an-id').expect(400);
  });
  it('create: 201 new, and the caller credentials are forwarded to the service', async () => {
    await request(app.getHttpServer()).post('/conversations').set(auth('alice')).send({ exchangeRequestId: ID }).expect(201);
    expect(svc.create).toHaveBeenLastCalledWith({ exchangeRequestId: ID }, 'alice', { Authorization: expect.stringMatching(/^Bearer /) });
  });
  it('create: 200 when the chat already existed', async () => {
    svc.create.mockResolvedValueOnce({ conversation: { _id: 'c1' }, created: false });
    await request(app.getHttpServer()).post('/conversations').set(auth('alice')).send({ exchangeRequestId: ID }).expect(200);
  });
  it('create validation: needs exchangeRequestId or title; no unknown fields', async () => {
    await request(app.getHttpServer()).post('/conversations').set(auth('a')).send({}).expect(400);
    await request(app.getHttpServer()).post('/conversations').set(auth('a')).send({ exchangeRequestId: 'x' }).expect(400);
    await request(app.getHttpServer()).post('/conversations').set(auth('a')).send({ title: 'T', createdBy: 'hacker' }).expect(400);
    await request(app.getHttpServer()).post('/conversations').set(auth('a')).send({ title: 'x'.repeat(101) }).expect(400);
  });
  it('internal activity route: wrong / missing key -> 401, right key -> 200', async () => {
    const body = { messageId: 'm', senderId: 's', text: 't', at: new Date().toISOString() };
    await request(app.getHttpServer()).post(`/conversations/${ID}/activity`).send(body).expect(401);
    await request(app.getHttpServer()).post(`/conversations/${ID}/activity`).set('x-internal-key', 'nope').send(body).expect(401);
    await request(app.getHttpServer()).post(`/conversations/${ID}/activity`).set('x-internal-key', KEY).send(body).expect(200);
  });
});
