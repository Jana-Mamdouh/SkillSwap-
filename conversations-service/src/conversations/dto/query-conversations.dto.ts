import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CONVERSATION_TYPES, ConversationType } from '../conversation.schema';

export class QueryConversationsDto {
  @ApiPropertyOptional({ default: false, description: 'true = only my archived chats, false = only active chats' })
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean()
  archived?: boolean;

  @ApiPropertyOptional({ enum: CONVERSATION_TYPES })
  @IsOptional() @IsIn(CONVERSATION_TYPES)
  type?: ConversationType;

  @ApiPropertyOptional({ description: 'Search in title, skill or participant ids' })
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;
}

export class PublicQueryDto {
  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}
