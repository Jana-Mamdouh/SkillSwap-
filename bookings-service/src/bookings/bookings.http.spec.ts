import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

/** HTTP-level test: real guard + pipes + interceptor + DTO validation, mocked service. */
describe('Bookings HTTP layer', () => {
  let app: INestApplication;
  const svc = {
    create: jest.fn(async (d, u, h) => ({ ...d, learnerId: u, h })),
    list: jest.fn(async (..._a: any[]) => []),
    upcoming: jest.fn(async () => []),
    findOne: jest.fn(async () => ({ _id: 'x' })),
    reschedule: jest.fn(async () => ({})),
    cancel: jest.fn(async () => ({ status: 'cancelled' })),
    complete: jest.fn(async () => ({ status: 'completed' })),
  };
  const SECRET = 's';
  const ID = '507f1f77bcf86cd799439011';
  const token = (sub: string) => jwt.sign({ sub }, SECRET);
  const auth = (u: string) => ({ Authorization: `Bearer ${token(u)}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [BookingsController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: BookingsService, useValue: svc }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false' } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('every route needs a token', async () => {
    const s = () => request(app.getHttpServer());
    await s().get('/bookings').expect(401);
    await s().get('/bookings/upcoming').expect(401);
    await s().get(`/bookings/${ID}`).expect(401);
    await s().post('/bookings').send({ slotId: ID }).expect(401);
    await s().patch(`/bookings/${ID}/cancel`).expect(401);
    await s().patch(`/bookings/${ID}/complete`).expect(401);
  });
  it('POST validates the body and takes the learner from the token', async () => {
    await request(app.getHttpServer()).post('/bookings').set(auth('alice')).send({ slotId: 'nope' }).expect(400);
    await request(app.getHttpServer()).post('/bookings').set(auth('alice')).send({ slotId: ID, learnerId: 'evil' }).expect(400);
    const res = await request(app.getHttpServer()).post('/bookings').set(auth('alice')).send({ slotId: ID, notes: 'hi' }).expect(201);
    expect(res.body.data.learnerId).toBe('alice');
    expect(res.body.data.h.authorization).toMatch(/^Bearer /); // identity is forwarded to the other services
  });
  it('GET /bookings?status= is validated; the route Person 5 calls works', async () => {
    await request(app.getHttpServer()).get('/bookings?status=weird').set(auth('alice')).expect(400);
    const res = await request(app.getHttpServer()).get('/bookings?status=completed').set(auth('alice')).expect(200);
    expect(res.body).toEqual({ success: true, data: [] });
    expect(svc.list).toHaveBeenLastCalledWith('alice', 'completed');
  });
  it('/upcoming is not swallowed by /:id, and bad ids are 400', async () => {
    await request(app.getHttpServer()).get('/bookings/upcoming').set(auth('alice')).expect(200);
    expect(svc.upcoming).toHaveBeenCalled();
    await request(app.getHttpServer()).get('/bookings/not-an-id').set(auth('alice')).expect(400);
  });
  it('reschedule needs a valid newSlotId', async () => {
    await request(app.getHttpServer()).patch(`/bookings/${ID}/reschedule`).set(auth('alice')).send({}).expect(400);
    await request(app.getHttpServer()).patch(`/bookings/${ID}/reschedule`).set(auth('alice')).send({ newSlotId: ID }).expect(200);
  });
});
