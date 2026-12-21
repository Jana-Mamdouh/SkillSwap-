import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { MessagesModule } from './messages/messages.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // own .env first, then an optional shared ../.env at the project root (one place for the Mongo link + JWT secret)
      envFilePath: ['.env', '../.env'],
      validationSchema: Joi.object({
        PORT: Joi.number().default(3012),
        MONGODB_URI: Joi.string().required(),
        MONGODB_DB: Joi.string().default('messages_db'),
        JWT_SECRET: Joi.string().required(),
        DEV_BYPASS_AUTH: Joi.string().valid('true', 'false').default('false'),
        CONVERSATIONS_SERVICE_URL: Joi.string().default('http://localhost:3011'),
        INTERNAL_API_KEY: Joi.string().required(),
        FRONTEND_ORIGIN: Joi.string().optional(),
      }),
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({ uri: c.get<string>('MONGODB_URI'), dbName: c.get<string>('MONGODB_DB') }),
    }),
    MessagesModule,
  ],
})
export class AppModule {}
