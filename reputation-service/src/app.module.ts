import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { FeatureModule } from './feature';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: Joi.object({ PORT: Joi.number().default(3010), MONGODB_URI: Joi.string().required(), JWT_SECRET: Joi.string().required(), DEV_BYPASS_AUTH: Joi.string().valid('true','false').default('false') }) }),
    MongooseModule.forRootAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: (config: ConfigService) => ({ uri: config.get<string>('MONGODB_URI'), dbName: 'reputation_db' }) }),
    FeatureModule,
  ],
})
export class AppModule {}
