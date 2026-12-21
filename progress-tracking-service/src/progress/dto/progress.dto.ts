import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ENTRY_TYPES, EntryType } from '../progress.schema';

export class RecordProgressDto {
  @ApiProperty({ example: 'Finished chapter 3 (loops) and solved 5 exercises' })
  @IsString() @IsNotEmpty() @MaxLength(500)
  note: string;

  @ApiPropertyOptional({ example: 45, description: 'Minutes spent learning' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1440)
  minutes?: number;
}

export class SetPercentageDto {
  @ApiProperty({ example: 60, minimum: 0, maximum: 100 })
  @Type(() => Number) @IsInt() @Min(0) @Max(100)
  percentage: number;

  @ApiPropertyOptional({ example: 'Feeling good about the basics' })
  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

export class RecordSessionDto {
  @ApiPropertyOptional({ description: 'id of a COMPLETED booking in the Bookings Service (Person 3). Without it the session is recorded manually.' })
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(64)
  bookingId?: string;

  @ApiPropertyOptional({ example: 60, description: 'Session length in minutes (taken from the booking when omitted)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1440)
  minutes?: number;

  @ApiPropertyOptional({ example: 'Pair programming session with Bob' })
  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

export class SyncSessionsDto {
  @ApiPropertyOptional({ description: 'Only count sessions for this goal' })
  @IsOptional() @IsMongoId()
  goalId?: string;
}

export class HistoryQueryDto {
  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: ENTRY_TYPES })
  @IsOptional() @IsIn(ENTRY_TYPES)
  type?: EntryType;
}
