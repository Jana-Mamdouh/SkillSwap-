import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateSlotDto, FeaturedQueryDto, QuerySlotsDto, UpdateSlotDto } from './dto/slot.dto';
import { SlotsService } from './slots.service';

const userId = (req: Request) => (req as any).user.sub as string;

@ApiTags('time-slots')
@Controller('slots')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Post()
  @ApiOperation({ summary: 'Add an available time slot' })
  create(@Body() dto: CreateSlotDto, @Req() req: Request) { return this.slots.create(dto, userId(req)); }

  @Get()
  @ApiOperation({ summary: 'View available time slots (optional ?ownerId=&status=&from=)' })
  findAll(@Query() q: QuerySlotsDto) { return this.slots.findAll(q); }

  @Public()
  @Get('featured')
  @ApiOperation({ summary: 'PUBLIC: the next available slots (for the Featured Learning Sessions page)' })
  featured(@Query() q: FeaturedQueryDto) { return this.slots.featured(q.limit ?? 6); }

  @Get('mine')
  @ApiOperation({ summary: 'All my time slots (any status)' })
  mine(@Req() req: Request) { return this.slots.findMine(userId(req)); }

  @Get(':id/availability')
  @ApiOperation({ summary: 'Check slot availability' })
  check(@Param('id', ParseObjectIdPipe) id: string) { return this.slots.check(id); }

  @Get(':id')
  @ApiOperation({ summary: 'One time slot' })
  findOne(@Param('id', ParseObjectIdPipe) id: string) { return this.slots.findOne(id); }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit my time slot (only while it is available)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateSlotDto, @Req() req: Request) { return this.slots.update(id, dto, userId(req)); }

  @Patch(':id/reserve')
  @ApiOperation({ summary: 'Mark my time slot as reserved by hand (block it)' })
  reserve(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.slots.reserveByOwner(id, userId(req)); }

  @Patch(':id/release')
  @ApiOperation({ summary: 'Free a time slot that I blocked by hand' })
  release(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.slots.releaseByOwner(id, userId(req)); }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete my time slot (only while it is available)' })
  remove(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.slots.remove(id, userId(req)); }
}
