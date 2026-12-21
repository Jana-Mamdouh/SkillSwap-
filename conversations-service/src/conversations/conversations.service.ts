import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RequestsClient } from '../requests-client/requests-client.service';
import { Conversation, ConversationDocument } from './conversation.schema';
import { ActivityDto } from './dto/activity.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { QueryConversationsDto } from './dto/query-conversations.dto';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class ConversationsService {
  constructor(
    @InjectModel(Conversation.name) private readonly model: Model<ConversationDocument>,
    private readonly requests: RequestsClient,
  ) {}

  /**
   * Create a conversation.
   *  - exchangeRequestId: the request must be ACCEPTED (checked in Person 2's service) and the caller must be one of
   *    its 2 users. One chat per request: calling it again returns the same chat (`created: false`).
   *  - title: a group discussion; the creator is always a participant.
   */
  async create(dto: CreateConversationDto, userId: string, authHeaders: Record<string, string>) {
    if (dto.exchangeRequestId) {
      const existing = await this.model.findOne({ exchangeRequestId: dto.exchangeRequestId }).lean();
      if (existing) {
        if (!existing.participants.includes(userId)) throw new ForbiddenException('You are not part of this exchange request');
        return { conversation: existing, created: false };
      }
      const request = await this.requests.getRequest(dto.exchangeRequestId, authHeaders);
      if (request.fromUserId !== userId && request.toUserId !== userId) throw new ForbiddenException('You are not part of this exchange request');
      if (request.status !== 'accepted') throw new BadRequestException(`You can start a conversation only after the exchange request is accepted (it is ${request.status})`);
      try {
        const created = await this.model.create({
          type: 'direct',
          participants: [request.fromUserId, request.toUserId],
          createdBy: userId,
          exchangeRequestId: request._id,
          skillTitle: request.offeredSkillTitle ? `${request.requestedSkillTitle} ⇄ ${request.offeredSkillTitle}` : request.requestedSkillTitle,
        });
        return { conversation: created.toObject(), created: true };
      } catch (e: any) {
        // both users pressed "Start conversation" at the same moment -> the unique index lets only one insert win
        if (e?.code === 11000) return { conversation: await this.model.findOne({ exchangeRequestId: dto.exchangeRequestId }).lean(), created: false };
        throw e;
      }
    }

    if (!dto.title?.trim()) throw new BadRequestException('title is required');
    const participants = [...new Set([userId, ...(dto.participantIds ?? []).map((p) => p.trim())])];
    const created = await this.model.create({
      type: 'group',
      title: dto.title!.trim(),
      description: dto.description ?? '',
      isPublic: dto.isPublic ?? false,
      participants,
      createdBy: userId,
    });
    return { conversation: created.toObject(), created: true };
  }

  /** My conversations, most recent activity first. Archived ones are hidden unless ?archived=true. */
  findMine(userId: string, q: QueryConversationsDto) {
    const filter: Record<string, any> = { participants: userId, archivedBy: q.archived ? userId : { $ne: userId } };
    if (q.type) filter.type = q.type;
    if (q.q?.trim()) {
      const rx = new RegExp(escapeRegex(q.q.trim()), 'i');
      filter.$or = [{ title: rx }, { skillTitle: rx }, { participants: rx }];
    }
    return this.model.find(filter).sort({ lastActivityAt: -1 }).lean();
  }

  /** Public community discussions (no login needed). */
  findPublic(limit = 20) {
    return this.model.find({ type: 'group', isPublic: true }).sort({ lastActivityAt: -1 }).limit(limit).lean();
  }

  /** Details: participants only — or anyone (even anonymous) when the discussion is public. */
  async findOne(id: string, userId?: string) {
    const c = await this.model.findById(id).lean();
    if (!c) throw new NotFoundException('Conversation not found');
    if (c.isPublic) return c;
    if (!userId) throw new UnauthorizedException('Log in to see this conversation');
    if (!c.participants.includes(userId)) throw new ForbiddenException('You are not a participant of this conversation');
    return c;
  }

  findByExchangeRequest(exchangeRequestId: string, userId: string) {
    return this.model.findOne({ exchangeRequestId, participants: userId }).lean();
  }

  private async mustParticipate(id: string, userId: string) {
    const c = await this.model.findById(id).lean();
    if (!c) throw new NotFoundException('Conversation not found');
    if (!c.participants.includes(userId)) throw new ForbiddenException('You are not a participant of this conversation');
    return c;
  }

  async archive(id: string, userId: string) {
    await this.mustParticipate(id, userId);
    return this.model.findByIdAndUpdate(id, { $addToSet: { archivedBy: userId } }, { new: true }).lean();
  }

  async unarchive(id: string, userId: string) {
    await this.mustParticipate(id, userId);
    return this.model.findByIdAndUpdate(id, { $pull: { archivedBy: userId } }, { new: true }).lean();
  }

  /** Group creator adds a user. Direct chats always stay between the 2 users of the exchange. */
  async addParticipant(id: string, userId: string, newUserId: string) {
    const c = await this.mustParticipate(id, userId);
    if (c.type === 'direct') throw new BadRequestException('A direct conversation always has exactly 2 participants');
    if (c.createdBy !== userId) throw new ForbiddenException('Only the creator of the discussion can add participants');
    if (c.participants.includes(newUserId)) throw new ConflictException(`${newUserId} is already a participant`);
    return this.model.findByIdAndUpdate(id, { $addToSet: { participants: newUserId } }, { new: true }).lean();
  }

  /** The creator can remove anyone; every user can remove HIMSELF (= leave). The creator cannot leave. */
  async removeParticipant(id: string, userId: string, removeUserId: string) {
    const c = await this.mustParticipate(id, userId);
    if (c.type === 'direct') throw new BadRequestException('You cannot leave a direct conversation — archive it instead');
    if (removeUserId !== userId && c.createdBy !== userId) throw new ForbiddenException('Only the creator can remove other participants');
    if (removeUserId === c.createdBy) throw new BadRequestException('The creator cannot be removed from the discussion');
    if (!c.participants.includes(removeUserId)) throw new NotFoundException(`${removeUserId} is not a participant`);
    return this.model.findByIdAndUpdate(id, { $pull: { participants: removeUserId, archivedBy: removeUserId } }, { new: true }).lean();
  }

  /** Anyone can join a PUBLIC discussion. */
  async join(id: string, userId: string) {
    const c = await this.model.findById(id).lean();
    if (!c) throw new NotFoundException('Conversation not found');
    if (!c.isPublic) throw new ForbiddenException('Only public discussions can be joined');
    return this.model.findByIdAndUpdate(id, { $addToSet: { participants: userId }, $pull: { archivedBy: userId } }, { new: true }).lean();
  }

  /** Internal (Messages Service): new message -> update preview and move the chat to the top. */
  async recordActivity(id: string, a: ActivityDto) {
    const at = new Date(a.at);
    const updated = await this.model
      .findOneAndUpdate(
        { _id: id, $or: [{ lastActivityAt: { $lte: at } }, { lastActivityAt: null }] }, // never go back in time if calls arrive out of order
        { lastActivityAt: at, lastMessage: { messageId: a.messageId, senderId: a.senderId, text: a.text.slice(0, 120), at } },
        { new: true },
      )
      .lean();
    if (!updated && !(await this.model.exists({ _id: id }))) throw new NotFoundException('Conversation not found');
    return { ok: true };
  }
}
