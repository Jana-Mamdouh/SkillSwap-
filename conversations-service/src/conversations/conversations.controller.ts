import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, Res, UnauthorizedException, UseGuards, UseInterceptors } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'crypto';
import { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { ConversationsService } from './conversations.service';
import { ActivityDto } from './dto/activity.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { AddParticipantDto } from './dto/participant.dto';
import { PublicQueryDto, QueryConversationsDto } from './dto/query-conversations.dto';

const userId = (req: Request) => (req as any).user?.sub as string;
const authHeaders = (req: Request) => (req as any).authHeaders as Record<string, string>;

@ApiTags('conversations')
@Controller('conversations')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService, private readonly config: ConfigService) {}

  @Post()
  @ApiOperation({ summary: 'Create a conversation: { exchangeRequestId } (direct chat after an ACCEPTED request) or { title, participantIds?, isPublic? } (group)' })
  async create(@Body() dto: CreateConversationDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { conversation, created } = await this.conversations.create(dto, userId(req), authHeaders(req));
    res.status(created ? 201 : 200); // 200 = the chat for this exchange request already existed
    return conversation;
  }

  @Get()
  @ApiOperation({ summary: 'My conversations, latest activity first (?archived=true for archived, ?type=, ?q=)' })
  findMine(@Query() q: QueryConversationsDto, @Req() req: Request) { return this.conversations.findMine(userId(req), q); }

  @Public() @Get('public')
  @ApiOperation({ summary: 'Public community discussions (no token needed — used by the ISR page)' })
  findPublic(@Query() q: PublicQueryDto) { return this.conversations.findPublic(q.limit); }

  @Get('by-request/:exchangeRequestId')
  @ApiOperation({ summary: 'The chat that belongs to an exchange request (null if not started yet)' })
  byRequest(@Param('exchangeRequestId', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.conversations.findByExchangeRequest(id, userId(req)); }

  @Public() @Get(':id')
  @ApiOperation({ summary: 'Conversation details (participants only; anyone for a public discussion)' })
  findOne(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.conversations.findOne(id, userId(req)); }

  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive the conversation (only for me)' })
  archive(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.conversations.archive(id, userId(req)); }

  @Patch(':id/unarchive')
  @ApiOperation({ summary: 'Move the conversation back to my active list' })
  unarchive(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.conversations.unarchive(id, userId(req)); }

  @Post(':id/participants')
  @ApiOperation({ summary: 'Add a participant (group creator only)' })
  addParticipant(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: AddParticipantDto, @Req() req: Request) {
    return this.conversations.addParticipant(id, userId(req), dto.userId.trim());
  }

  @Delete(':id/participants/:userId')
  @ApiOperation({ summary: 'Remove a participant (creator), or leave (your own user id)' })
  removeParticipant(@Param('id', ParseObjectIdPipe) id: string, @Param('userId') remove: string, @Req() req: Request) {
    return this.conversations.removeParticipant(id, userId(req), remove);
  }

  @Post(':id/join')
  @ApiOperation({ summary: 'Join a public discussion' })
  join(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) { return this.conversations.join(id, userId(req)); }

  /** INTERNAL — only the Messages Service knows INTERNAL_API_KEY. Not meant for the frontend / gateway. */
  @Public() @Post(':id/activity') @HttpCode(200)
  @ApiHeader({ name: 'x-internal-key', required: true })
  @ApiOperation({ summary: 'INTERNAL (Messages Service): record the last message of a conversation' })
  activity(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: ActivityDto, @Headers('x-internal-key') key?: string) {
    const expected = Buffer.from(this.config.get<string>('INTERNAL_API_KEY') ?? '');
    const given = Buffer.from(key ?? '');
    if (!expected.length || given.length !== expected.length || !timingSafeEqual(given, expected)) throw new UnauthorizedException('Invalid internal key');
    return this.conversations.recordActivity(id, dto);
  }
}
