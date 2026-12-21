import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AvailabilityClient } from '../availability-client/availability-client.service';
import { RequestsClient } from '../requests-client/requests-client.service';
import { Booking, BookingDocument, BookingStatus } from './booking.schema';
import { CreateBookingDto } from './dto/booking.dto';

type Headers = Record<string, string>;

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectModel(Booking.name) private readonly model: Model<BookingDocument>,
    private readonly availability: AvailabilityClient,
    private readonly requests: RequestsClient,
  ) {}

  private isParticipant(b: { learnerId: string; providerId: string }, userId: string) {
    return b.learnerId === userId || b.providerId === userId;
  }

  /** A scheduled booking of the same person that overlaps this time. */
  private async assertNoClash(userId: string, start: Date, end: Date, exceptId?: string) {
    const clash = await this.model.exists({
      status: 'scheduled',
      $or: [{ learnerId: userId }, { providerId: userId }],
      startAt: { $lt: end },
      endAt: { $gt: start },
      ...(exceptId && { _id: { $ne: exceptId } }),
    });
    if (clash) throw new ConflictException('You already have a session at this time');
  }

  /** Check a slot with the Availability Service: not mine, still free, still in the future. */
  private async checkSlot(slotId: string, userId: string, headers: Headers) {
    const slot = await this.availability.getSlot(slotId, headers);
    if (slot.ownerId === userId) throw new BadRequestException('You cannot book your own time slot');
    if (slot.status !== 'available' || new Date(slot.startAt).getTime() <= Date.now()) throw new ConflictException('This time slot is not available');
    return slot;
  }

  /**
   * Book a session:
   *  1. check the slot, 2. (optional) check the ACCEPTED exchange request (Person 2),
   *  3. save the booking, 4. send the `booking.created` WEBHOOK; the Availability Service reserves the slot atomically.
   *  If the slot was taken in the meantime (409) the booking is removed again.
   */
  async create(dto: CreateBookingDto, learnerId: string, headers: Headers) {
    const slot = await this.checkSlot(dto.slotId, learnerId, headers);
    const providerId = slot.ownerId;
    const start = new Date(slot.startAt);
    const end = new Date(slot.endAt);

    let skillTitle = dto.skillTitle ?? slot.skillTitle;
    let skillId: string | undefined;
    if (dto.exchangeRequestId) {
      const request = await this.requests.getRequest(dto.exchangeRequestId, headers);
      if (request.status !== 'accepted') throw new BadRequestException('The exchange request must be accepted first');
      const pair = [request.fromUserId, request.toUserId];
      if (!pair.includes(learnerId) || !pair.includes(providerId)) throw new BadRequestException('This exchange request is not between you and the owner of the time slot');
      skillId = request.requestedSkillId;
      skillTitle = skillTitle ?? request.requestedSkillTitle;
    }

    await this.assertNoClash(learnerId, start, end);
    await this.assertNoClash(providerId, start, end);

    const booking = await this.model.create({
      learnerId,
      providerId,
      slotId: dto.slotId,
      startAt: start,
      endAt: end,
      durationMinutes: Math.round((end.getTime() - start.getTime()) / 60000),
      skillTitle,
      skillId,
      exchangeRequestId: dto.exchangeRequestId,
      notes: dto.notes ?? '',
    });

    try {
      await this.availability.sendWebhook({ event: 'booking.created', bookingId: String(booking._id), slotId: dto.slotId });
    } catch (e) {
      await booking.deleteOne(); // the slot could not be reserved: no booking
      throw e;
    }
    return booking.toObject();
  }

  /** My sessions (as learner or provider). */
  list(userId: string, status?: BookingStatus) {
    return this.model.find({ $or: [{ learnerId: userId }, { providerId: userId }], ...(status && { status }) }).sort({ startAt: -1 }).lean();
  }

  /** My upcoming sessions: scheduled and not finished yet, soonest first. */
  upcoming(userId: string) {
    return this.model.find({ $or: [{ learnerId: userId }, { providerId: userId }], status: 'scheduled', endAt: { $gte: new Date() } }).sort({ startAt: 1 }).lean();
  }

  async findOne(id: string, userId: string) {
    const booking = await this.model.findById(id).lean();
    if (!booking) throw new NotFoundException('Booking not found');
    if (!this.isParticipant(booking, userId)) throw new ForbiddenException('This booking is not yours');
    return booking;
  }

  private async scheduled(id: string, userId: string) {
    const booking = await this.model.findById(id);
    if (!booking) throw new NotFoundException('Booking not found');
    if (!this.isParticipant(booking, userId)) throw new ForbiddenException('This booking is not yours');
    if (booking.status !== 'scheduled') throw new ConflictException(`This booking is already ${booking.status}`);
    return booking;
  }

  /** The learner moves the session to another free slot of the same provider (webhook `booking.rescheduled`). */
  async reschedule(id: string, newSlotId: string, userId: string, headers: Headers) {
    const booking = await this.scheduled(id, userId);
    if (booking.learnerId !== userId) throw new ForbiddenException('Only the person who booked can reschedule (the provider can cancel instead)');
    if (booking.slotId === newSlotId) throw new BadRequestException('Choose a different time slot');
    const slot = await this.checkSlot(newSlotId, userId, headers);
    if (slot.ownerId !== booking.providerId) throw new BadRequestException('The new time slot must belong to the same person');
    const start = new Date(slot.startAt);
    const end = new Date(slot.endAt);
    await this.assertNoClash(booking.learnerId, start, end, id);

    await this.availability.sendWebhook({ event: 'booking.rescheduled', bookingId: id, slotId: newSlotId, previousSlotId: booking.slotId });
    booking.slotId = newSlotId;
    booking.startAt = start;
    booking.endAt = end;
    booking.durationMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
    booking.rescheduleCount += 1;
    await booking.save();
    return booking.toObject();
  }

  /** Cancel (learner or provider). The slot is freed first (webhook `booking.cancelled`). */
  async cancel(id: string, userId: string) {
    const booking = await this.scheduled(id, userId);
    try {
      await this.availability.sendWebhook({ event: 'booking.cancelled', bookingId: id, slotId: booking.slotId });
    } catch (e) {
      if (!(e instanceof NotFoundException)) throw e; // slot already gone: nothing to free
    }
    booking.status = 'cancelled';
    booking.cancelledBy = userId;
    booking.cancelledAt = new Date();
    await booking.save();
    return booking.toObject();
  }

  /** Mark as completed (learner or provider). The slot stays reserved. */
  async complete(id: string, userId: string) {
    const booking = await this.scheduled(id, userId);
    booking.status = 'completed';
    booking.completedAt = new Date();
    await booking.save();
    this.availability
      .sendWebhook({ event: 'booking.completed', bookingId: id, slotId: booking.slotId })
      .catch((e) => this.logger.warn(`completed webhook failed: ${e.message}`)); // informational only
    return booking.toObject();
  }
}
