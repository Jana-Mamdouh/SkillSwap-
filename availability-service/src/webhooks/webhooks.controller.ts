import { Body, Controller, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { BookingWebhookDto } from '../slots/dto/slot.dto';
import { SlotsService } from '../slots/slots.service';
import { WebhookSecretGuard } from './webhook-secret.guard';

@ApiTags('webhooks')
@Controller('webhooks')
@UseGuards(WebhookSecretGuard)
@UseInterceptors(ResponseInterceptor)
export class WebhooksController {
  constructor(private readonly slots: SlotsService) {}

  @Post('bookings')
  @HttpCode(200)
  @ApiHeader({ name: 'x-webhook-secret', required: true })
  @ApiOperation({ summary: 'WEBHOOK (from the Bookings Service): booking created / cancelled / rescheduled / completed -> update the time slot status' })
  bookings(@Body() dto: BookingWebhookDto) { return this.slots.handleBookingWebhook(dto); }
}
