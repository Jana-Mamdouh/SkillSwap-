import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SERVICE_ROUTES, targetOf } from './routes';

/** GET /health -> the routing table and whether each service answers (used to check a deployment). */
@Controller('health')
export class HealthController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  async health() {
    const services = await Promise.all(
      SERVICE_ROUTES.map(async (r) => {
        const target = targetOf(r, { [r.env]: this.config.get<string>(r.env) });
        try {
          // any HTTP answer (even 401/404) means the service is up
          const response = await fetch(`${target}/health`, { signal: AbortSignal.timeout(5000) });
          return { route: `/api/${r.segment}`, service: r.service, target, up: response.ok };
        } catch {
          return { route: `/api/${r.segment}`, service: r.service, target, up: false };
        }
      }),
    );
    return { gateway: 'ok', services };
  }
}
