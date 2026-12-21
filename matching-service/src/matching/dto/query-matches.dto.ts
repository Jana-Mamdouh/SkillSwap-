import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;

/** Validated query-string for GET /matches/me. All filters are optional. */
export class QueryMatchesDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 100, description: 'Only matches with score >= minScore' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  minScore?: number;

  @ApiPropertyOptional({ description: 'Only matches where the skill they offer is in this category' })
  @IsOptional() @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional({ enum: LEVELS, description: 'Level of the skill they offer' })
  @IsOptional() @IsIn(LEVELS)
  level?: (typeof LEVELS)[number];

  @ApiPropertyOptional({ description: 'true = only mutual exchanges (they also want something I offer)' })
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean()
  mutualOnly?: boolean;

  @ApiPropertyOptional({ description: 'Search a skill title or a user id' })
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}

export class SuggestedMatchesDto {
  @ApiPropertyOptional({ default: 6, maximum: 20 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20)
  limit?: number;
}

export class RecommendedDto {
  @ApiPropertyOptional({ default: 8, maximum: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30)
  limit?: number;
}
