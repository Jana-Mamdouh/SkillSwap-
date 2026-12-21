import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateGoalDto, CreateMilestoneDto } from './dto/create-goal.dto';
import { PopularQueryDto, QueryGoalsDto, SetStatusDto, SetTargetDateDto, UpdateMilestoneDto } from './dto/goal-misc.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalsService } from './goals.service';

const userId = (req: Request) => (req as any).user.sub as string;
/** The identity headers of the caller (forwarded to my Progress Service). */
const identity = (req: Request) => {
  const h: Record<string, string> = {};
  if (req.headers.authorization) h.authorization = req.headers.authorization as string;
  if (req.headers['x-user-id']) h['x-user-id'] = req.headers['x-user-id'] as string;
  if (!h.authorization && (req as any).user?.sub) h['x-user-id'] = (req as any).user.sub; // dev bypass via ?userId=
  return h;
};

@ApiTags('learning-goals')
@Controller('goals')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a learning goal (optionally with a target date and milestones)' })
  create(@Body() dto: CreateGoalDto, @Req() req: Request) { return this.goals.create(dto, userId(req)); }

  @Get()
  @ApiOperation({ summary: 'View my learning goals (optional ?status=active|completed|paused)' })
  mine(@Query() q: QueryGoalsDto, @Req() req: Request) { return this.goals.findMine(userId(req), q.status); }

  @Public() @Get('popular')
  @ApiOperation({ summary: 'PUBLIC: the most popular goals (skills most users are learning) — used by the ISR page' })
  popular(@Query() q: PopularQueryDto) { return this.goals.popular(q.limit); }

  @Get(':id')
  @ApiOperation({ summary: 'One goal with its milestones (owner only)' })
  findOne(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.goals.findOne(id, userId(req)); }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a goal (title, description, skill, category, target date)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateGoalDto, @Req() req: Request) { return this.goals.update(id, dto, userId(req)); }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a goal (and its progress)' })
  remove(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.goals.remove(id, userId(req), identity(req)); }

  @Patch(':id/target-date')
  @ApiOperation({ summary: 'Set / change / remove (null) the target completion date' })
  setTargetDate(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetTargetDateDto, @Req() req: Request) { return this.goals.setTargetDate(id, dto, userId(req)); }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Change the status: active | completed | paused (the Progress Service sets completed at 100%)' })
  setStatus(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetStatusDto, @Req() req: Request) { return this.goals.setStatus(id, dto.status, userId(req)); }

  @Get(':id/milestones')
  @ApiOperation({ summary: 'View the milestones of a goal, in order' })
  milestones(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.goals.listMilestones(id, userId(req)); }

  @Post(':id/milestones')
  @ApiOperation({ summary: 'Add a learning milestone' })
  addMilestone(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: CreateMilestoneDto, @Req() req: Request) { return this.goals.addMilestone(id, dto, userId(req)); }

  @Patch(':id/milestones/:milestoneId')
  @ApiOperation({ summary: 'Rename / reorder a milestone' })
  updateMilestone(@Param('id', ParseObjectIdPipe) id: string, @Param('milestoneId', ParseObjectIdPipe) milestoneId: string, @Body() dto: UpdateMilestoneDto, @Req() req: Request) {
    return this.goals.updateMilestone(id, milestoneId, dto, userId(req));
  }

  @Delete(':id/milestones/:milestoneId')
  @ApiOperation({ summary: 'Delete a milestone' })
  removeMilestone(@Param('id', ParseObjectIdPipe) id: string, @Param('milestoneId', ParseObjectIdPipe) milestoneId: string, @Req() req: Request) {
    return this.goals.removeMilestone(id, milestoneId, userId(req));
  }
}
