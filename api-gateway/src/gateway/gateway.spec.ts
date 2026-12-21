import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as http from 'http';
import { AddressInfo } from 'net';
import request from 'supertest';
import { AppModule } from '../app.module';
import { resolveRoute, SERVICE_ROUTES } from './routes';

describe('routing table', () => {
  it('maps /api/<segment>/... to the service path', () => {
    expect(resolveRoute('/api/skills')).toMatchObject({ upstreamPath: '/skills', route: { service: 'skills-service' } });
    expect(resolveRoute('/api/bookings/507f?status=completed')?.upstreamPath).toBe('/bookings/507f?status=completed');
    expect(resolveRoute('/api/slots/featured?limit=3')?.route.service).toBe('availability-service');
    expect(resolveRoute('/api/matches/recommended')?.route.service).toBe('matching-service');
  });
  it('unknown segments and the webhook are not routed', () => {
    expect(resolveRoute('/api/nothing')).toBeNull();
    expect(resolveRoute('/api/webhooks/bookings')).toBeNull();
    expect(resolveRoute('/skills')).toBeNull();
  });
  it('/api/skillsX is not /api/skills', () => {
    expect(resolveRoute('/api/skillsX')).toBeNull();
  });
});

/** Real proxying against two tiny fake services (no database needed). */
describe('API Gateway (proxy)', () => {
  let app: INestApplication;
  let upstream: http.Server;
  const seen: any[] = [];

  beforeAll(async () => {
    upstream = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, data: { echoed: req.url } }));
      });
    }).listen(0);
    const port = (upstream.address() as AddressInfo).port;
    const env: Record<string, string> = { DEV_BYPASS_AUTH: 'true', SKILLS_SERVICE_URL: `http://127.0.0.1:${port}`, BOOKINGS_SERVICE_URL: `http://127.0.0.1:${port}`, SLOTS_UNUSED: 'x', AVAILABILITY_SERVICE_URL: 'http://127.0.0.1:1' };
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue({ get: (k: string) => env[k] })
      .compile();
    app = mod.createNestApplication({ bodyParser: false });
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    upstream.close();
  });

  it('forwards GET with the query string, rewriting /api/skills -> /skills', async () => {
    const res = await request(app.getHttpServer()).get('/api/skills/abc?x=1').expect(200);
    expect(res.body.data.echoed).toBe('/skills/abc?x=1');
  });
  it('forwards POST body and the Authorization header untouched', async () => {
    const res = await request(app.getHttpServer()).post('/api/bookings').set('Authorization', 'Bearer tok').send({ slotId: 'a' }).expect(200);
    expect(res.body.data.echoed).toBe('/bookings');
    const last = seen[seen.length - 1];
    expect(last).toMatchObject({ method: 'POST', auth: 'Bearer tok' });
    expect(JSON.parse(last.body)).toEqual({ slotId: 'a' });
  });
  it('a service that is down gives 502 (not a crash)', async () => {
    const res = await request(app.getHttpServer()).get('/api/slots').expect(502);
    expect(res.body.error).toBe('Bad Gateway');
  });
  it('unknown route gives 404', async () => {
    await request(app.getHttpServer()).get('/api/unknown').expect(404);
    await request(app.getHttpServer()).get('/api/webhooks/bookings').expect(404);
  });
  it('GET /health lists the services', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.gateway).toBe('ok');
    expect(res.body.services).toHaveLength(SERVICE_ROUTES.length);
    expect(res.body.services.find((s: any) => s.service === 'skills-service').up).toBe(true);
    expect(res.body.services.find((s: any) => s.service === 'availability-service').up).toBe(false);
  });
});
