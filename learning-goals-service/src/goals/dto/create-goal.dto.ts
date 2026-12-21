import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsISO8601, IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class CreateMilestoneDto {
  @ApiProperty({ example: 'Finish the Python basics course' })
  @IsString() @IsNotEmpty() @MaxLength(120)
  title: string;
}

export class CreateGoalDto {
  @ApiProperty({ example: 'Learn Python in 3 months' })
  @IsString() @MinLength(3) @MaxLength(120)
  title: string;

  @ApiPropertyOptional({ example: 'I want to automate my reports.' })
  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: 'Python', description: 'The skill I want to learn' })
  @IsString() @IsNotEmpty() @MaxLength(80)
  skillTitle: string;

  @ApiPropertyOptional({ description: '_id of a wanted skill in the Skills Service (Person 1)' })
  @IsOptional() @IsMongoId()
  skillId?: string;

  @ApiPropertyOptional({ description: '_id of a category in the Categories Service (Person 1)' })
  @IsOptional() @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional({ example: '2027-03-01', description: 'Target completion date (ISO 8601, not in the past)' })
  @IsOptional() @IsISO8601()
  targetDate?: string;

  @ApiPropertyOptional({ type: [CreateMilestoneDto], description: 'Initial milestones, in order' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => CreateMilestoneDto)
  milestones?: CreateMilestoneDto[];
}
