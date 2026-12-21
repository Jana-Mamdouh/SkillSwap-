import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { WebhookSecretGuard } from '../webhooks/webhook-secret.guard';
import { WebhooksController } from '../webhooks/webhooks.controller';
import { SlotsController } from './slots.controller';
import { SlotsService } from './slots.service';
import { TimeSlot, TimeSlotSchema } from './time-slot.schema';

@Module({
  imports: [ConfigModule, MongooseModule.forFeature([{ name: TimeSlot.name, schema: TimeSlotSchema }])],
  controllers: [SlotsController, WebhooksController],
  providers: [SlotsService, JwtAuthGuard, WebhookSecretGuard, ResponseInterceptor],
})
export class SlotsModule {}
