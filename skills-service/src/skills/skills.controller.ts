import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateSkillDto } from './dto/create-skill.dto';
import { QuerySkillsDto } from './dto/query-skills.dto';
import { RecentSkillsDto } from './dto/recent-skills.dto';
import { UpdateSkillDto } from './dto/update-skill.dto';
import { SkillsService } from './skills.service';

const userId = (req: Request) => (req as any).user.sub as string;

@ApiTags('skills')
@Controller('skills')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class SkillsController {
  constructor(private readonly skills: SkillsService) {}

  @Post()
  @ApiOperation({ summary: 'Add a skill (offered or wanted) for the logged-in user' })
  create(@Body() dto: CreateSkillDto, @Req() req: Request) { return this.skills.create(dto, userId(req)); }

  @Get('mine')
  @ApiOperation({ summary: 'Skills of the logged-in user' })
  mine(@Req() req: Request) { return this.skills.findAll({ ownerId: userId(req) }); }

  @Public() @Get('search')
  @ApiOperation({ summary: 'Search skills by text (title/description), optional filters' })
  search(@Query() query: QuerySkillsDto) { return this.skills.search(query); }

  @Public() @Get('filter')
  @ApiOperation({ summary: 'Filter by level, type (offered/wanted), category, owner' })
  filter(@Query() query: QuerySkillsDto) { return this.skills.findAll(query); }

  @Public() @Get('recent')
  @ApiOperation({ summary: 'Skills created after `since` (used by the Explore short-polling)' })
  recent(@Query() query: RecentSkillsDto) { return this.skills.recent(query.since); }

  @Public() @Get('count')
  @ApiOperation({ summary: 'Number of skills in a category (used by Categories Service)' })
  count(@Query('categoryId', ParseObjectIdPipe) categoryId: string) { return this.skills.countByCategory(categoryId); }

  @Public() @Get()
  @ApiOperation({ summary: 'View all skills' })
  findAll(@Query() query: QuerySkillsDto) { return this.skills.findAll(query); }

  @Public() @Get(':id/owner-rating')
  @ApiOperation({ summary: 'Person 6 integration: rating summary from Reviews Service' })
  ownerRating(@Param('id', ParseObjectIdPipe) id: string) { return this.skills.ownerRating(id); }

  @Public() @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string) { return this.skills.findOne(id); }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a skill (owner only)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateSkillDto, @Req() req: Request) {
    return this.skills.update(id, dto, userId(req));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a skill (owner only)' })
  remove(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.skills.remove(id, userId(req)); }
}
