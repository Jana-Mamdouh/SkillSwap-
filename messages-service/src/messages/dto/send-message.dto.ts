import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsMongoId, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_MESSAGE_LENGTH } from '../message.schema';

export class SendMessageDto {
  @ApiProperty() @IsMongoId() conversationId: string;

  @ApiProperty({ example: 'Hi! When are you free for our first Python session?', maxLength: MAX_MESSAGE_LENGTH })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty({ message: 'Message cannot be empty' }) @MaxLength(MAX_MESSAGE_LENGTH)
  content: string;
}
