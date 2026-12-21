import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { CategoriesModule } from './categories/categories.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(3002),
        MONGODB_URI: Joi.string().required(),
        JWT_SECRET: Joi.string().required(),
        DEV_BYPASS_AUTH: Joi.string().valid('true', 'false').default('false'),
        SKILLS_SERVICE_URL: Joi.string().default('http://localhost:3001'),
        FRONTEND_ORIGIN: Joi.string().optional(),
      }),
    }),
    MongooseModule.forRootAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: (c: ConfigService) => ({ uri: c.get<string>('MONGODB_URI'), dbName: 'categories_db' }) }),
    HttpModule.register({ timeout: 5000, maxRedirects: 3 }),
    CategoriesModule,
  ],
})
export class AppModule {}
