import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { GOAL_STATUSES, GoalStatus } from '../goal.schema';

export class SetTargetDateDto {
  @ApiProperty({ example: '2027-03-01', nullable: true, description: 'New target completion date, or null to remove it' })
  @ValidateIf((o) => o.targetDate !== null) @IsISO8601()
  targetDate: string | null;
}

export class SetStatusDto {
  @ApiProperty({ enum: GOAL_STATUSES })
  @IsIn(GOAL_STATUSES)
  status: GoalStatus;
}

export class QueryGoalsDto {
  @ApiPropertyOptional({ enum: GOAL_STATUSES })
  @IsOptional() @IsIn(GOAL_STATUSES)
  status?: GoalStatus;
}

export class PopularQueryDto {
  @ApiPropertyOptional({ default: 10, maximum: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}

export class UpdateMilestoneDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({ description: 'Position of the milestone (0 = first)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  order?: number;
}
