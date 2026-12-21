import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { BookingsModule } from './bookings/bookings.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(3007),
        MONGODB_URI: Joi.string().required(),
        JWT_SECRET: Joi.string().required(),
        DEV_BYPASS_AUTH: Joi.string().valid('true', 'false').default('false'),
        AVAILABILITY_SERVICE_URL: Joi.string().default('http://localhost:3008'),
        WEBHOOK_SECRET: Joi.string().required(),
        REQUESTS_SERVICE_URL: Joi.string().default('http://localhost:3004'),
        FRONTEND_ORIGIN: Joi.string().optional(),
      }),
    }),
    MongooseModule.forRootAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: (c: ConfigService) => ({ uri: c.get<string>('MONGODB_URI'), dbName: 'bookings_db' }) }),
    BookingsModule,
  ],
})
export class AppModule {}
