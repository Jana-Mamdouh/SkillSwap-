import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateRequestDto {
  @ApiProperty({ description: '_id of the skill I want to learn (an OFFERED skill of the other user)' })
  @IsMongoId()
  requestedSkillId: string;

  @ApiPropertyOptional({ description: '_id of the skill I offer in return (one of MY offered skills)' })
  @IsOptional() @IsMongoId()
  offeredSkillId?: string;

  @ApiPropertyOptional({ example: 'Hi! I can help you with Figma in exchange for Python lessons.' })
  @IsOptional() @IsString() @MaxLength(500)
  message?: string;
}
