import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateRequestDto } from './dto/create-request.dto';
import { QueryRequestsDto, UpdatesQueryDto } from './dto/query-requests.dto';
import { DEFAULT_LONG_POLL_MS, RequestsService } from './requests.service';

const userId = (req: Request) => (req as any).user.sub as string;

/** Every route needs a user (token `sub`, or `x-user-id` in DEV_BYPASS_AUTH mode). */
@ApiTags('exchange-requests')
@Controller('requests')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post()
  @ApiOperation({ summary: 'Send an exchange request to the owner of a skill' })
  create(@Body() dto: CreateRequestDto, @Req() req: Request) { return this.requests.create(dto, userId(req)); }

  @Get('incoming')
  @ApiOperation({ summary: 'Requests other users sent to me (optional ?status=)' })
  incoming(@Query() q: QueryRequestsDto, @Req() req: Request) { return this.requests.incoming(userId(req), q.status); }

  @Get('outgoing')
  @ApiOperation({ summary: 'Requests I sent (optional ?status=)' })
  outgoing(@Query() q: QueryRequestsDto, @Req() req: Request) { return this.requests.outgoing(userId(req), q.status); }

  @Get('updates')
  @ApiOperation({
    summary: 'REAL-TIME (HTTP long polling): holds the request open until one of my requests changes (accepted / rejected / cancelled / new) or the timeout ends',
  })
  async updates(@Query() q: UpdatesQueryDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // stop waiting as soon as the browser closes the connection (use `res`, not `req`: `req` emits 'close' right after the GET is read)
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    return this.requests.waitForUpdates(userId(req), q.since ? new Date(q.since) : new Date(), q.timeout ?? DEFAULT_LONG_POLL_MS, abort.signal);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One request (sender or receiver only)' })
  findOne(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.requests.findOne(id, userId(req)); }

  @Patch(':id/accept')
  @ApiOperation({ summary: 'Accept a pending request (receiver only)' })
  accept(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.requests.accept(id, userId(req)); }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Reject a pending request (receiver only)' })
  reject(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.requests.reject(id, userId(req)); }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel my pending request (sender only)' })
  cancel(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.requests.cancel(id, userId(req)); }
}
