import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional } from 'class-validator';

export class RecentSkillsDto {
  @ApiPropertyOptional({ example: '2026-01-01T10:00:00.000Z', description: 'Only skills created after this instant' })
  @IsOptional() @IsISO8601()
  since?: string;
}
