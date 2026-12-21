import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { User, UserSchema } from './user.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
@Module({
  imports:[ConfigModule.forRoot({isGlobal:true,validationSchema:Joi.object({PORT:Joi.number().default(3013),MONGODB_URI:Joi.string().required(),JWT_SECRET:Joi.string().min(32).required()})}),
    MongooseModule.forRootAsync({imports:[ConfigModule],inject:[ConfigService],useFactory:(c:ConfigService)=>({uri:c.getOrThrow<string>('MONGODB_URI'),dbName:'auth_db'})}),
    MongooseModule.forFeature([{name:User.name,schema:UserSchema}])],
  controllers:[AuthController],providers:[AuthService,AuthGuard]
})
export class AppModule {}
