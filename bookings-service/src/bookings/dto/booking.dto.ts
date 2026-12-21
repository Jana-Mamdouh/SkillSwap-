import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';
import { BOOKING_STATUSES } from '../booking.schema';

export class CreateBookingDto {
  @ApiProperty({ description: 'the time slot to book (Availability Service)' }) @IsMongoId() slotId: string;
  @ApiPropertyOptional({ description: 'an ACCEPTED exchange request between the two users (Person 2)' }) @IsOptional() @IsMongoId() exchangeRequestId?: string;
  @ApiPropertyOptional({ example: 'Guitar basics' }) @IsOptional() @IsString() @MaxLength(100) skillTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class RescheduleBookingDto {
  @ApiProperty({ description: 'another free slot of the same provider' }) @IsMongoId() newSlotId: string;
}

export class QueryBookingsDto {
  @ApiPropertyOptional({ enum: BOOKING_STATUSES }) @IsOptional() @IsIn(BOOKING_STATUSES as unknown as string[]) status?: 'scheduled' | 'completed' | 'cancelled';
}
