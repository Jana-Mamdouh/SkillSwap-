import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { GoalsModule } from './goals/goals.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(3005),
        MONGODB_URI: Joi.string().required(),
        JWT_SECRET: Joi.string().required(),
        DEV_BYPASS_AUTH: Joi.string().valid('true', 'false').default('false'),
        PROGRESS_SERVICE_URL: Joi.string().default('http://localhost:3006'),
        FRONTEND_ORIGIN: Joi.string().optional(),
      }),
    }),
    MongooseModule.forRootAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: (c: ConfigService) => ({ uri: c.get<string>('MONGODB_URI'), dbName: 'learning_goals_db' }) }),
    GoalsModule,
  ],
})
export class AppModule {}
