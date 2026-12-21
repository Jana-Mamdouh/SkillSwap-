import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { SkillsController } from './skills.controller';
import { SkillsService } from './skills.service';

/** HTTP-level test: real guard + pipes + interceptor + DTO validation, mocked service. */
describe('Skills HTTP layer', () => {
  let app: INestApplication;
  const svc = { create: jest.fn(async (d, o) => ({ ...d, ownerId: o })), findAll: jest.fn(async () => []), findOne: jest.fn(async () => ({ _id: 'x' })), remove: jest.fn(async () => ({ message: 'ok' })) };
  const SECRET = 'test-secret';
  const body = { title: 'Python', description: 'd', categoryId: '507f1f77bcf86cd799439011', level: 'Advanced', type: 'offered' };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [SkillsController],
      providers: [JwtAuthGuard, ResponseInterceptor, { provide: SkillsService, useValue: svc }, { provide: ConfigService, useValue: { get: (k: string) => ({ JWT_SECRET: SECRET, DEV_BYPASS_AUTH: 'false' } as any)[k] } }],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('GET /skills is public and wrapped in {success,data}', async () => {
    const res = await request(app.getHttpServer()).get('/skills').expect(200);
    expect(res.body).toEqual({ success: true, data: [] });
  });
  it('POST /skills without token -> 401', () => request(app.getHttpServer()).post('/skills').send(body).expect(401));
  it('POST /skills with bad token -> 401', () => request(app.getHttpServer()).post('/skills').set('Authorization', 'Bearer nope').send(body).expect(401));
  it('POST /skills with valid JWT -> 201 and ownerId = sub', async () => {
    const token = jwt.sign({ sub: 'user42' }, SECRET);
    const res = await request(app.getHttpServer()).post('/skills').set('Authorization', `Bearer ${token}`).send(body).expect(201);
    expect(res.body.data.ownerId).toBe('user42');
  });
  it('POST /skills with invalid body -> 400', async () => {
    const token = jwt.sign({ sub: 'u' }, SECRET);
    await request(app.getHttpServer()).post('/skills').set('Authorization', `Bearer ${token}`).send({ ...body, level: 'Expert', hacker: 1 }).expect(400);
  });
  it('GET /skills/not-an-id -> 400 (ParseObjectIdPipe)', () => request(app.getHttpServer()).get('/skills/not-an-id').expect(400));
  it('GET /skills?level=Bad -> 400 (query DTO)', () => request(app.getHttpServer()).get('/skills?level=Bad').expect(400));
  it('DELETE without token -> 401', () => request(app.getHttpServer()).delete('/skills/507f1f77bcf86cd799439011').expect(401));
});
