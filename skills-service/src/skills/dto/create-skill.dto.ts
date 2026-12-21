import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SKILL_LEVELS, SKILL_TYPES, SkillLevel, SkillType } from '../skill.schema';

export class CreateSkillDto {
  @ApiProperty({ example: 'Python' })
  @IsString() @IsNotEmpty() @MaxLength(80)
  title: string;

  @ApiProperty({ example: 'I can teach Python fundamentals' })
  @IsString() @IsNotEmpty() @MaxLength(1000)
  description: string;

  @ApiProperty({ description: '_id of a category from the Categories Service' })
  @IsMongoId()
  categoryId: string;

  @ApiProperty({ enum: SKILL_LEVELS })
  @IsIn(SKILL_LEVELS)
  level: SkillLevel;

  @ApiProperty({ enum: SKILL_TYPES, description: 'offered = I can teach it, wanted = I want to learn it' })
  @IsIn(SKILL_TYPES)
  type: SkillType;
}
