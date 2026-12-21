import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { SKILL_LEVELS, SKILL_TYPES, SkillLevel, SkillType } from '../skill.schema';

/** Validated query-string for GET /skills, /skills/filter and /skills/search. */
export class QuerySkillsDto {
  @ApiPropertyOptional({ description: 'Search text (title or description)' })
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ enum: SKILL_LEVELS })
  @IsOptional() @IsIn(SKILL_LEVELS)
  level?: SkillLevel;

  @ApiPropertyOptional({ enum: SKILL_TYPES })
  @IsOptional() @IsIn(SKILL_TYPES)
  type?: SkillType;

  @ApiPropertyOptional()
  @IsOptional() @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(100)
  ownerId?: string;

  @ApiPropertyOptional({ default: 100, maximum: 200 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limit?: number;
}
