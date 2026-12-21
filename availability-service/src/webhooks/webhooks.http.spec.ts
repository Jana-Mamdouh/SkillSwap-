import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { SlotsController } from '../slots/slots.controller';
import { SlotsService } from '../slots/slots.service';
import { WebhookSecretGuard } from './webhook-secret.guard';
import { WebhooksController } from './webhooks.controller';

/** HTTP-level test: real guards + pipes + interceptor + DTO validation, mocked service. */
describe('Availability HTTP layer', () => {
  let app: INestApplication;
  const svc = {
    handleBookingWebhook: jest.fn(async (d) => ({ slot: { _id: d.slotId } })),
    featured: jest.fn(async () => []),
    findAll: jest.fn(async () => []),
    create: jest.fn(async (d, u) => ({ ...d, ownerId: u })),
  };
  const SECRET = 'jwt-secret';
  const HOOK = 'hook-secret';
  const ID = '507f1f77bcf86cd799439011';
  const token = (sub: string) => jwt.sign({ sub }, SECRET);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [SlotsController, WebhooksController],
      providers: [JwtAuthGuard, WebhookSecretGuard, ResponseInterceptor, { provide: SlotsService, useValue: svc }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false', WEBHOOK_SECRET: HOOK } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('webhook: no / wrong secret -> 401, the service is not called', async () => {
    const body = { event: 'booking.created', bookingId: 'b1', slotId: ID };
    await request(app.getHttpServer()).post('/webhooks/bookings').send(body).expect(401);
    await request(app.getHttpServer()).post('/webhooks/bookings').set('x-webhook-secret', 'nope').send(body).expect(401);
    expect(svc.handleBookingWebhook).not.toHaveBeenCalled();
  });
  it('webhook: a JWT is not enough (needs the secret)', () => {
    return request(app.getHttpServer()).post('/webhooks/bookings').set('Authorization', `Bearer ${token('u')}`).send({ event: 'booking.created', bookingId: 'b1', slotId: ID }).expect(401);
  });
  it('webhook: right secret -> 200 and wrapped { success, data }', async () => {
    const res = await request(app.getHttpServer()).post('/webhooks/bookings').set('x-webhook-secret', HOOK).send({ event: 'booking.created', bookingId: 'b1', slotId: ID }).expect(200);
    expect(res.body).toEqual({ success: true, data: { slot: { _id: ID } } });
  });
  it('webhook: validates the body (unknown event, bad slot id, extra fields)', async () => {
    const h = (b: any) => request(app.getHttpServer()).post('/webhooks/bookings').set('x-webhook-secret', HOOK).send(b);
    await h({ event: 'booking.exploded', bookingId: 'b1', slotId: ID }).expect(400);
    await h({ event: 'booking.created', bookingId: 'b1', slotId: 'nope' }).expect(400);
    await h({ event: 'booking.created', bookingId: 'b1', slotId: ID, hack: 1 }).expect(400);
  });
  it('slots: featured is public, the rest needs a token', async () => {
    await request(app.getHttpServer()).get('/slots/featured').expect(200);
    await request(app.getHttpServer()).get('/slots').expect(401);
    await request(app.getHttpServer()).get('/slots/mine').expect(401);
    await request(app.getHttpServer()).post('/slots').send({}).expect(401);
  });
  it('slots: POST validates dates and uses the token user as owner', async () => {
    const post = (b: any) => request(app.getHttpServer()).post('/slots').set('Authorization', `Bearer ${token('bob')}`).send(b);
    await post({ startAt: 'tomorrow', endAt: 'later' }).expect(400);
    await post({ startAt: '2030-01-10T15:00:00.000Z', endAt: '2030-01-10T16:00:00.000Z', ownerId: 'evil' }).expect(400); // ownerId is not allowed in the body
    const ok = await post({ startAt: '2030-01-10T15:00:00.000Z', endAt: '2030-01-10T16:00:00.000Z' }).expect(201);
    expect(ok.body.data.ownerId).toBe('bob');
  });
});
