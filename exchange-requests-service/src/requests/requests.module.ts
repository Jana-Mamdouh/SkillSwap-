import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { SkillsClientModule } from '../skills-client/skills-client.module';
import { ExchangeRequest, ExchangeRequestSchema } from './exchange-request.schema';
import { RequestEvents } from './request-events.service';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [ConfigModule, SkillsClientModule, MongooseModule.forFeature([{ name: ExchangeRequest.name, schema: ExchangeRequestSchema }])],
  controllers: [RequestsController],
  providers: [RequestsService, RequestEvents, JwtAuthGuard, ResponseInterceptor],
})
export class RequestsModule {}
