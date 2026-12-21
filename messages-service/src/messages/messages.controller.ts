import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { ConversationsClient } from '../conversations-client/conversations-client.service';
import { ChatGateway } from './chat.gateway';
import { HistoryQueryDto } from './dto/history-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { MessagesService } from './messages.service';

const auth = (req: Request) => ({ userId: (req as any).user?.sub as string, headers: ((req as any).authHeaders ?? {}) as Record<string, string> });

/**
 * REST API of the Messages Service. The live chat page uses the WebSocket (ChatGateway) for sending,
 * but every REST action is ALSO pushed to the connected sockets, so both ways stay consistent.
 */
@ApiTags('messages')
@Controller('messages')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ResponseInterceptor)
@ApiBearerAuth()
export class MessagesController {
  constructor(private readonly messages: MessagesService, private readonly gateway: ChatGateway, private readonly conversations: ConversationsClient) {}

  @Post()
  @ApiOperation({ summary: 'Send a text message (participants only). Also delivered live over the WebSocket.' })
  async send(@Body() dto: SendMessageDto, @Req() req: Request) {
    const { message, participants } = await this.messages.send(dto.conversationId, dto.content, auth(req));
    this.gateway.broadcastNew(message, participants);
    return message;
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'My unread messages: { total, byConversation: { <conversationId>: n } }' })
  unread(@Req() req: Request) { return this.messages.unreadCount(auth(req).userId); }

  @Public() @Get('conversation/:conversationId')
  @ApiOperation({ summary: 'Message history, oldest first (?before=ISO&limit=). Participants only — anyone for a public discussion.' })
  history(@Param('conversationId', ParseObjectIdPipe) id: string, @Query() q: HistoryQueryDto, @Req() req: Request) {
    return this.messages.history(id, auth(req), q.before, q.limit ?? 50);
  }

  @Patch('conversation/:conversationId/read')
  @ApiOperation({ summary: 'Mark all messages of a conversation as read for me' })
  async readAll(@Param('conversationId', ParseObjectIdPipe) id: string, @Req() req: Request) {
    const a = auth(req);
    await this.conversations.assertParticipant(id, a.userId, a.headers);
    const result = await this.messages.markConversationRead(id, a.userId);
    this.gateway.broadcastRead(result);
    return result;
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one message as read' })
  async readOne(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) {
    const message = await this.messages.markRead(id, auth(req).userId);
    this.gateway.broadcastRead({ conversationId: message.conversationId, userId: auth(req).userId, readAt: new Date().toISOString() });
    return message;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete my own message (it stays as "message deleted")' })
  async remove(@Param('id', ParseObjectIdPipe) id: string, @Req() req: Request) {
    const message = await this.messages.remove(id, auth(req).userId);
    this.gateway.broadcastDeleted(message);
    return message;
  }
}
