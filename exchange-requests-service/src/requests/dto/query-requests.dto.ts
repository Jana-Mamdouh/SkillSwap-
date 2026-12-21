import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';
import { REQUEST_STATUSES, RequestStatus } from '../exchange-request.schema';

export class QueryRequestsDto {
  @ApiPropertyOptional({ enum: REQUEST_STATUSES })
  @IsOptional() @IsIn(REQUEST_STATUSES)
  status?: RequestStatus;
}

/** Query of the HTTP LONG POLLING endpoint GET /requests/updates */
export class UpdatesQueryDto {
  @ApiPropertyOptional({ example: '2026-12-11T10:00:00.000Z', description: 'Return requests changed AFTER this instant (default: now)' })
  @IsOptional() @IsISO8601()
  since?: string;

  @ApiPropertyOptional({ default: 25000, maximum: 30000, description: 'How long (ms) the server may hold the request open waiting for a change' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(30000)
  timeout?: number;
}
