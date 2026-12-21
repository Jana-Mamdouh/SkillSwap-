import { Body, Controller, Delete, Get, MessageEvent, Param, Patch, Post, Query, Req, Sse, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { interval, map, merge, Observable, of } from 'rxjs';
import { identity, userId } from '../common/identity';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { HistoryQueryDto, RecordProgressDto, RecordSessionDto, SetPercentageDto, SyncSessionsDto } from './dto/progress.dto';
import { ProgressEvents } from './progress-events.service';
import { Actor, ProgressService } from './progress.service';

const actor = (req: Request): Actor => ({ userId: userId(req), headers: identity(req) });
const HEARTBEAT_MS = 20_000;

/** Every route needs a user (token `sub`, or `x-user-id` in DEV_BYPASS_AUTH mode). */
@ApiTags('progress-tracking')
@Controller('progress')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class ProgressController {
  constructor(private readonly progress: ProgressService, private readonly events: ProgressEvents) {}

  @Sse('stream')
  @ApiOperation({
    summary: 'REAL-TIME (Server-Sent Events): a stream that pushes my progress changes. First event "snapshot", then "progress" events and a "heartbeat". EventSource cannot send headers: use ?access_token=<jwt> (or ?userId= in DEV_BYPASS_AUTH mode).',
  })
  async stream(@Req() req: Request): Promise<Observable<MessageEvent>> {
    const user = userId(req);
    const snapshot = await this.progress.snapshot(user);
    return merge(
      of<MessageEvent>({ type: 'snapshot', data: snapshot }),
      this.events.stream(user).pipe(map((e): MessageEvent => ({ type: 'progress', data: e }))),
      interval(HEARTBEAT_MS).pipe(map((): MessageEvent => ({ type: 'heartbeat', data: { at: new Date().toISOString() } }))),
    );
  }

  @Get('me')
  @ApiOperation({ summary: 'The progress of all my goals (percentage, milestones, sessions)' })
  me(@Req() req: Request) { return this.progress.me(userId(req)); }

  @Get('stats')
  @ApiOperation({ summary: 'View learning statistics (totals + activity of the last 7 days)' })
  stats(@Req() req: Request) { return this.progress.stats(userId(req)); }

  @Post('sessions/sync')
  @ApiOperation({ summary: 'INTEGRATION: count my completed sessions from the Bookings Service (Person 3) toward the matching goals' })
  sync(@Body() dto: SyncSessionsDto, @Req() req: Request) { return this.progress.syncSessions(dto, actor(req)); }

  @Get('goals/:goalId')
  @ApiOperation({ summary: 'Current progress of one goal' })
  one(@Param('goalId', ParseObjectIdPipe) goalId: string, @Req() req: Request) { return this.progress.getProgress(goalId, actor(req)); }

  @Get('goals/:goalId/history')
  @ApiOperation({ summary: 'View the progress history of a goal (newest first; ?type=&limit=)' })
  history(@Param('goalId', ParseObjectIdPipe) goalId: string, @Query() q: HistoryQueryDto, @Req() req: Request) { return this.progress.history(goalId, q, actor(req)); }

  @Post('goals/:goalId/entries')
  @ApiOperation({ summary: 'Record learning progress (a note, optionally the minutes spent)' })
  record(@Param('goalId', ParseObjectIdPipe) goalId: string, @Body() dto: RecordProgressDto, @Req() req: Request) { return this.progress.recordProgress(goalId, dto, actor(req)); }

  @Patch('goals/:goalId/percentage')
  @ApiOperation({ summary: 'Update the completion percentage (0-100)' })
  percentage(@Param('goalId', ParseObjectIdPipe) goalId: string, @Body() dto: SetPercentageDto, @Req() req: Request) { return this.progress.setPercentage(goalId, dto, actor(req)); }

  @Post('goals/:goalId/milestones/:milestoneId/complete')
  @ApiOperation({ summary: 'Mark a milestone as completed' })
  complete(@Param('goalId', ParseObjectIdPipe) goalId: string, @Param('milestoneId', ParseObjectIdPipe) milestoneId: string, @Req() req: Request) {
    return this.progress.completeMilestone(goalId, milestoneId, actor(req));
  }

  @Delete('goals/:goalId/milestones/:milestoneId/complete')
  @ApiOperation({ summary: 'Re-open a milestone (undo "completed")' })
  reopen(@Param('goalId', ParseObjectIdPipe) goalId: string, @Param('milestoneId', ParseObjectIdPipe) milestoneId: string, @Req() req: Request) {
    return this.progress.reopenMilestone(goalId, milestoneId, actor(req));
  }

  @Post('goals/:goalId/sessions')
  @ApiOperation({ summary: 'Record a completed learning session (optionally from a completed booking)' })
  session(@Param('goalId', ParseObjectIdPipe) goalId: string, @Body() dto: RecordSessionDto, @Req() req: Request) { return this.progress.recordSession(goalId, dto, actor(req)); }

  @Delete('goals/:goalId')
  @ApiOperation({ summary: 'Delete the progress + history of a goal (called by the Goals Service when a goal is deleted)' })
  remove(@Param('goalId', ParseObjectIdPipe) goalId: string, @Req() req: Request) { return this.progress.removeForGoal(goalId, userId(req)); }
}
