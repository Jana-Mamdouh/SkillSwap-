import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { identity, userId } from '../common/identity';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { BookingsService } from './bookings.service';
import { CreateBookingDto, QueryBookingsDto, RescheduleBookingDto } from './dto/booking.dto';

/** Every route needs a user (token `sub`, or `x-user-id` in DEV_BYPASS_AUTH mode). */
@ApiTags('bookings')
@Controller('bookings')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a session booking (reserves the slot through a webhook)' })
  create(@Body() dto: CreateBookingDto, @Req() req: Request) { return this.bookings.create(dto, userId(req), identity(req)); }

  @Get()
  @ApiOperation({ summary: 'My sessions (optional ?status=scheduled|completed|cancelled)' })
  list(@Query() q: QueryBookingsDto, @Req() req: Request) { return this.bookings.list(userId(req), q.status); }

  @Get('upcoming')
  @ApiOperation({ summary: 'View upcoming sessions' })
  upcoming(@Req() req: Request) { return this.bookings.upcoming(userId(req)); }

  @Get(':id')
  @ApiOperation({ summary: 'View booking details (learner or provider only)' })
  findOne(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.bookings.findOne(id, userId(req)); }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule a session to another free slot of the same provider' })
  reschedule(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: RescheduleBookingDto, @Req() req: Request) { return this.bookings.reschedule(id, dto.newSlotId, userId(req), identity(req)); }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel a session (frees the slot through a webhook)' })
  cancel(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.bookings.cancel(id, userId(req)); }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Mark a session as completed' })
  complete(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.bookings.complete(id, userId(req)); }
}
