import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SkillsClient } from '../skills-client/skills-client.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { ExchangeRequest, ExchangeRequestDocument, RequestStatus } from './exchange-request.schema';
import { RequestEvents } from './request-events.service';

export const DEFAULT_LONG_POLL_MS = 25_000;
const SAFETY_CHECK_MS = 5_000;

@Injectable()
export class RequestsService {
  constructor(
    @InjectModel(ExchangeRequest.name) private readonly model: Model<ExchangeRequestDocument>,
    private readonly skills: SkillsClient,
    private readonly events: RequestEvents,
  ) {}

  /** Send an exchange request. The receiver is the owner of the requested skill (checked in the Skills Service). */
  async create(dto: CreateRequestDto, fromUserId: string) {
    const requested = await this.skills.getSkill(dto.requestedSkillId);
    if (requested.type !== 'offered') throw new BadRequestException('You can only request a skill that the other user offers');
    if (requested.ownerId === fromUserId) throw new BadRequestException('You cannot send an exchange request to yourself');

    let offeredTitle: string | undefined;
    if (dto.offeredSkillId) {
      const offered = await this.skills.getSkill(dto.offeredSkillId);
      if (offered.ownerId !== fromUserId) throw new ForbiddenException('You can only offer your own skills');
      if (offered.type !== 'offered') throw new BadRequestException('The skill you give in return must be one of your offered skills');
      offeredTitle = offered.title;
    }

    const toUserId = requested.ownerId;
    const duplicate = await this.model.exists({ fromUserId, toUserId, requestedSkillId: dto.requestedSkillId, status: 'pending' });
    if (duplicate) throw new ConflictException('You already have a pending request for this skill');

    const created = await this.model.create({
      fromUserId,
      toUserId,
      requestedSkillId: dto.requestedSkillId,
      requestedSkillTitle: requested.title,
      offeredSkillId: dto.offeredSkillId,
      offeredSkillTitle: offeredTitle,
      message: dto.message ?? '',
    });
    this.events.notify(fromUserId, toUserId);
    return created.toObject();
  }

  /** Requests other users sent to me. */
  incoming(userId: string, status?: RequestStatus) {
    return this.model.find({ toUserId: userId, ...(status && { status }) }).sort({ createdAt: -1 }).lean();
  }

  /** Requests I sent. */
  outgoing(userId: string, status?: RequestStatus) {
    return this.model.find({ fromUserId: userId, ...(status && { status }) }).sort({ createdAt: -1 }).lean();
  }

  async findOne(id: string, userId: string) {
    const request = await this.model.findById(id).lean();
    if (!request) throw new NotFoundException('Exchange request not found');
    if (request.fromUserId !== userId && request.toUserId !== userId) throw new ForbiddenException('This request is not yours');
    return request;
  }

  accept(id: string, userId: string) { return this.transition(id, userId, 'receiver', 'accepted'); }
  reject(id: string, userId: string) { return this.transition(id, userId, 'receiver', 'rejected'); }
  cancel(id: string, userId: string) { return this.transition(id, userId, 'sender', 'cancelled'); }

  /**
   * Only a PENDING request can change. The update is atomic (`status: 'pending'` is part of the filter),
   * so two simultaneous answers can never both win.
   */
  private async transition(id: string, userId: string, role: 'receiver' | 'sender', to: Exclude<RequestStatus, 'pending'>) {
    const request = await this.model.findById(id).lean();
    if (!request) throw new NotFoundException('Exchange request not found');
    if (role === 'receiver' && request.toUserId !== userId) throw new ForbiddenException(`Only the receiver can ${to === 'accepted' ? 'accept' : 'reject'} this request`);
    if (role === 'sender' && request.fromUserId !== userId) throw new ForbiddenException('Only the sender can cancel this request');

    const updated = await this.model
      .findOneAndUpdate({ _id: id, status: 'pending' }, { status: to, respondedAt: new Date() }, { new: true })
      .lean();
    if (!updated) {
      const current = await this.model.findById(id).lean();
      throw new ConflictException(`This request is already ${current?.status ?? 'closed'}`);
    }
    this.events.notify(updated.fromUserId, updated.toUserId);
    return updated;
  }

  /**
   * HTTP LONG POLLING.
   * Returns the requests (sent or received by `userId`) that changed after `since`.
   *  - if something already changed  -> answers immediately
   *  - otherwise the request is HELD OPEN until a change happens (woken by RequestEvents),
   *    the timeout expires, or the client disconnects (`signal` aborted)  -> `changed: false`
   * The client immediately calls it again with the new `since`.
   */
  async waitForUpdates(userId: string, since: Date, timeoutMs = DEFAULT_LONG_POLL_MS, signal?: AbortSignal) {
    const find = () =>
      this.model
        .find({ $or: [{ fromUserId: userId }, { toUserId: userId }], updatedAt: { $gt: since } })
        .sort({ updatedAt: 1 })
        .lean();
    const respond = (requests: any[]) => ({ changed: requests.length > 0, requests, serverTime: new Date().toISOString() });

    const immediate = await find();
    if (immediate.length || timeoutMs <= 0) return respond(immediate);

    return new Promise<ReturnType<typeof respond>>((resolve) => {
      let done = false;
      let checking = false;
      const finish = (requests: any[]) => {
        if (done) return;
        done = true;
        unsubscribe();
        clearTimeout(timer);
        clearInterval(safety);
        signal?.removeEventListener('abort', onAbort);
        resolve(respond(requests));
      };
      const check = async () => {
        if (done || checking) return;
        checking = true;
        try { const items = await find(); if (items.length) finish(items); } catch { /* keep waiting, the timeout will answer */ } finally { checking = false; }
      };
      const onAbort = () => finish([]);
      // subscribe BEFORE the timers so no change can slip between the first check and the subscription
      const unsubscribe = this.events.subscribe(userId, check);
      const timer = setTimeout(() => finish([]), timeoutMs);
      const safety = setInterval(check, SAFETY_CHECK_MS);
      signal?.addEventListener('abort', onAbort);
      if (signal?.aborted) return onAbort();
      check(); // covers a change that happened right after the first find()
    });
  }
}
