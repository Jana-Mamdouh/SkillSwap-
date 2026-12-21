import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { BookingsClient } from './bookings-client.service';

@Module({
  imports: [HttpModule.register({ timeout: 5000, maxRedirects: 3 })],
  providers: [BookingsClient],
  exports: [BookingsClient],
})
export class BookingsClientModule {}
