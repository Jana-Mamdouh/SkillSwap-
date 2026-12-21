import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingWebhookDto, CreateSlotDto, QuerySlotsDto, UpdateSlotDto } from './dto/slot.dto';
import { TimeSlot, TimeSlotDocument } from './time-slot.schema';

export const MIN_SLOT_MINUTES = 15;
export const MAX_SLOT_MINUTES = 8 * 60;

@Injectable()
export class SlotsService {
  private readonly logger = new Logger(SlotsService.name);

  constructor(@InjectModel(TimeSlot.name) private readonly model: Model<TimeSlotDocument>) {}

  /** start must be in the future, end after start, length between 15 minutes and 8 hours */
  private assertRange(start: Date, end: Date) {
    if (isNaN(start.getTime()) || isNaN(end.getTime())) throw new BadRequestException('Invalid date');
    if (start.getTime() <= Date.now()) throw new BadRequestException('The time slot must start in the future');
    const minutes = (end.getTime() - start.getTime()) / 60000;
    if (minutes <= 0) throw new BadRequestException('endAt must be after startAt');
    if (minutes < MIN_SLOT_MINUTES) throw new BadRequestException(`A time slot must be at least ${MIN_SLOT_MINUTES} minutes`);
    if (minutes > MAX_SLOT_MINUTES) throw new BadRequestException('A time slot can be at most 8 hours');
  }

  private async assertNoOverlap(ownerId: string, start: Date, end: Date, exceptId?: string) {
    const clash = await this.model.exists({ ownerId, startAt: { $lt: end }, endAt: { $gt: start }, ...(exceptId && { _id: { $ne: exceptId } }) });
    if (clash) throw new ConflictException('This time overlaps another one of your time slots');
  }

  private async owned(id: string, userId: string) {
    const slot = await this.model.findById(id);
    if (!slot) throw new NotFoundException('Time slot not found');
    if (slot.ownerId !== userId) throw new ForbiddenException('This time slot is not yours');
    return slot;
  }

  async create(dto: CreateSlotDto, ownerId: string) {
    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    this.assertRange(start, end);
    await this.assertNoOverlap(ownerId, start, end);
    const created = await this.model.create({ ownerId, startAt: start, endAt: end, skillTitle: dto.skillTitle, note: dto.note });
    return created.toObject();
  }

  /** Edit the time / topic. A reserved slot cannot be changed (the booking depends on it). */
  async update(id: string, dto: UpdateSlotDto, userId: string) {
    const slot = await this.owned(id, userId);
    if (slot.status === 'reserved') throw new ConflictException('A reserved time slot cannot be edited');
    const start = dto.startAt ? new Date(dto.startAt) : slot.startAt;
    const end = dto.endAt ? new Date(dto.endAt) : slot.endAt;
    if (dto.startAt || dto.endAt) {
      this.assertRange(start, end);
      await this.assertNoOverlap(userId, start, end, id);
    }
    slot.startAt = start;
    slot.endAt = end;
    if (dto.skillTitle !== undefined) slot.skillTitle = dto.skillTitle;
    if (dto.note !== undefined) slot.note = dto.note;
    await slot.save();
    return slot.toObject();
  }

  async remove(id: string, userId: string) {
    const slot = await this.owned(id, userId);
    if (slot.status === 'reserved') throw new ConflictException('A reserved time slot cannot be deleted. Cancel the booking first');
    await slot.deleteOne();
    return { deleted: true };
  }

  /** Slots of everybody (default: available and not started yet). */
  findAll(q: QuerySlotsDto) {
    const from = q.from ? new Date(q.from) : new Date();
    return this.model
      .find({ status: q.status ?? 'available', startAt: { $gt: from }, ...(q.ownerId && { ownerId: q.ownerId }) })
      .sort({ startAt: 1 })
      .limit(200)
      .lean();
  }

  /** All the slots of the caller (any status), newest first by start time. */
  findMine(userId: string) {
    return this.model.find({ ownerId: userId }).sort({ startAt: 1 }).lean();
  }

  async findOne(id: string) {
    const slot = await this.model.findById(id).lean();
    if (!slot) throw new NotFoundException('Time slot not found');
    return slot;
  }

  /** Check slot availability: is it free and still in the future? */
  async check(id: string) {
    const slot = await this.findOne(id);
    const future = slot.startAt.getTime() > Date.now();
    return { slotId: String(slot._id), available: slot.status === 'available' && future, status: slot.status, startAt: slot.startAt, endAt: slot.endAt, ownerId: slot.ownerId };
  }

  /** Public: the next free slots (used by the "Featured Learning Sessions" ISR page). */
  featured(limit = 6) {
    return this.model.find({ status: 'available', startAt: { $gt: new Date() } }).sort({ startAt: 1 }).limit(limit).lean();
  }

  /**
   * Mark a slot as reserved. The change is atomic (`status: 'available'` is part of the filter),
   * so two bookings can never reserve the same slot. Repeating the same booking id is accepted (webhook retry).
   */
  async reserve(id: string, bookingId?: string) {
    const updated = await this.model.findOneAndUpdate({ _id: id, status: 'available' }, { status: 'reserved', bookingId }, { new: true }).lean();
    if (updated) return updated;
    const existing = await this.model.findById(id).lean();
    if (!existing) throw new NotFoundException('Time slot not found');
    if (bookingId && existing.bookingId === bookingId) return existing;
    throw new ConflictException('This time slot is already reserved');
  }

  /** Free a reserved slot again. With a bookingId, only the slot reserved by that booking is freed. */
  async release(id: string, bookingId?: string) {
    const filter: any = { _id: id, status: 'reserved' };
    if (bookingId) filter.bookingId = bookingId;
    const updated = await this.model.findOneAndUpdate(filter, { status: 'available', $unset: { bookingId: 1 } }, { new: true }).lean();
    if (updated) return updated;
    const existing = await this.model.findById(id).lean();
    if (!existing) throw new NotFoundException('Time slot not found');
    return existing; // already free (or reserved by another booking): nothing to do
  }

  /** The owner blocks one of their own slots by hand ("Mark time slots as reserved"). */
  async reserveByOwner(id: string, userId: string) {
    await this.owned(id, userId);
    return this.reserve(id);
  }

  /** The owner frees a slot they blocked by hand. A slot reserved by a booking is freed by cancelling the booking. */
  async releaseByOwner(id: string, userId: string) {
    const slot = await this.owned(id, userId);
    if (slot.bookingId) throw new ConflictException('This slot is reserved by a booking. Cancel the booking to free it');
    return this.release(id);
  }

  /** WEBHOOK from the Bookings Service: keeps the slot status in step with the booking. */
  async handleBookingWebhook(dto: BookingWebhookDto) {
    this.logger.log(`webhook ${dto.event} booking=${dto.bookingId} slot=${dto.slotId}`);
    switch (dto.event) {
      case 'booking.created':
        return { slot: await this.reserve(dto.slotId, dto.bookingId) };
      case 'booking.cancelled':
        return { slot: await this.release(dto.slotId, dto.bookingId) };
      case 'booking.rescheduled': {
        const slot = await this.reserve(dto.slotId, dto.bookingId); // first the new slot (fails with 409 if taken: nothing is released)
        if (dto.previousSlotId) await this.release(dto.previousSlotId, dto.bookingId);
        return { slot };
      }
      case 'booking.completed':
        return { slot: await this.findOne(dto.slotId) }; // a completed session keeps its slot reserved
    }
  }
}
