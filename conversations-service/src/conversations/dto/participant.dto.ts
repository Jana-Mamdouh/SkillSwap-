import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AddParticipantDto {
  @ApiProperty({ example: 'carol' })
  @IsString() @IsNotEmpty() @MaxLength(100)
  userId: string;
}
