import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { SLOT_STATUSES } from '../time-slot.schema';

export class CreateSlotDto {
  @ApiProperty({ example: '2030-01-10T15:00:00.000Z' }) @IsDateString() startAt: string;
  @ApiProperty({ example: '2030-01-10T16:00:00.000Z' }) @IsDateString() endAt: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) skillTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class UpdateSlotDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() startAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) skillTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class QuerySlotsDto {
  @ApiPropertyOptional({ description: 'only the slots of this user' }) @IsOptional() @IsString() ownerId?: string;
  @ApiPropertyOptional({ enum: SLOT_STATUSES, description: 'default: available' }) @IsOptional() @IsIn(SLOT_STATUSES as unknown as string[]) status?: 'available' | 'reserved';
  @ApiPropertyOptional({ description: 'ISO date: only slots that start after it (default: now)' }) @IsOptional() @IsDateString() from?: string;
}

export class FeaturedQueryDto {
  @ApiPropertyOptional({ default: 6 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) limit?: number;
}

export const WEBHOOK_EVENTS = ['booking.created', 'booking.cancelled', 'booking.rescheduled', 'booking.completed'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Body of the webhook that the Bookings Service sends. */
export class BookingWebhookDto {
  @ApiProperty({ enum: WEBHOOK_EVENTS }) @IsIn(WEBHOOK_EVENTS as unknown as string[]) event: WebhookEvent;
  @ApiProperty() @IsString() bookingId: string;
  /** the slot of the booking (the NEW slot for booking.rescheduled) */
  @ApiProperty() @IsMongoId() slotId: string;
  /** booking.rescheduled only: the slot that was freed */
  @ApiPropertyOptional() @IsOptional() @IsMongoId() previousSlotId?: string;
}
