import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import * as Joi from 'joi';
import { GatewayAuthMiddleware } from './auth/gateway-auth.middleware';
import { AllExceptionsFilter } from './errors/all-exceptions.filter';
import { RequestIdMiddleware } from './errors/request-id.middleware';
import { GatewayMiddleware } from './gateway/gateway.middleware';
import { HealthController } from './gateway/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(8080),
        JWT_SECRET: Joi.string().optional(), // required unless DEV_BYPASS_AUTH=true (checked in GatewayAuthMiddleware)
        DEV_BYPASS_AUTH: Joi.string().valid('true', 'false').default('false'),
        PROXY_TIMEOUT_MS: Joi.number().default(60000),
        FRONTEND_ORIGIN: Joi.string().optional(),
        AUTH_SERVICE_URL: Joi.string().optional(),
        SKILLS_SERVICE_URL: Joi.string().optional(),
        CATEGORIES_SERVICE_URL: Joi.string().optional(),
        MATCHING_SERVICE_URL: Joi.string().optional(),
        REQUESTS_SERVICE_URL: Joi.string().optional(),
        GOALS_SERVICE_URL: Joi.string().optional(),
        PROGRESS_SERVICE_URL: Joi.string().optional(),
        BOOKINGS_SERVICE_URL: Joi.string().optional(),
        AVAILABILITY_SERVICE_URL: Joi.string().optional(),
        REVIEWS_SERVICE_URL: Joi.string().optional(),
        REPUTATION_SERVICE_URL: Joi.string().optional(),
        CONVERSATIONS_SERVICE_URL: Joi.string().optional(),
        MESSAGES_SERVICE_URL: Joi.string().optional(),
      }),
    }),
  ],
  controllers: [HealthController],
  providers: [GatewayAuthMiddleware, GatewayMiddleware, { provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
    consumer.apply(GatewayAuthMiddleware, GatewayMiddleware).forRoutes('api');
  }
}
