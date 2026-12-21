import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

/**
 * Two ways to create a conversation:
 *  1) { exchangeRequestId }           -> a DIRECT chat between the 2 users of an ACCEPTED exchange request
 *  2) { title, participantIds?, isPublic? } -> a GROUP discussion (public ones appear on the community page)
 */
export class CreateConversationDto {
  @ApiPropertyOptional({ description: '_id of an ACCEPTED exchange request (Person 2). Creates / returns the direct chat of its 2 users.' })
  @ValidateIf((o) => !o.title)
  @IsMongoId({ message: 'exchangeRequestId must be a valid id (or send a title to create a group discussion)' })
  exchangeRequestId?: string;

  @ApiPropertyOptional({ example: 'Learning Python together', description: 'Required for a group discussion' })
  @ValidateIf((o) => !o.exchangeRequestId)
  @IsString() @IsNotEmpty() @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ example: 'Share resources and ask questions' })
  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ type: [String], example: ['bob', 'carol'], description: 'Other users to add to a group (you are added automatically)' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @IsNotEmpty({ each: true }) @MaxLength(100, { each: true })
  participantIds?: string[];

  @ApiPropertyOptional({ default: false, description: 'Group only: show it on Public Community Discussions (anyone can read and join)' })
  @IsOptional() @IsBoolean()
  isPublic?: boolean;
}
