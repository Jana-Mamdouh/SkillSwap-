import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SlotsService } from './slots.service';

const ID = '507f1f77bcf86cd799439011';
const OTHER = '507f1f77bcf86cd799439012';
const lean = <T>(v: T) => ({ lean: async () => v });
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

describe('SlotsService', () => {
  let model: any;
  let service: SlotsService;
  const doc = (o: any = {}) => ({ _id: ID, ownerId: 'bob', status: 'available', startAt: new Date(inHours(2)), endAt: new Date(inHours(3)), save: jest.fn(async function (this: any) { return this; }), deleteOne: jest.fn(), toObject() { return { ...this }; }, ...o });

  beforeEach(() => {
    model = {
      create: jest.fn(async (d) => ({ toObject: () => ({ _id: ID, status: 'available', ...d }) })),
      exists: jest.fn(async () => null),
      find: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    service = new SlotsService(model);
  });

  describe('create / validation', () => {
    it('creates a slot for the caller', async () => {
      const res: any = await service.create({ startAt: inHours(2), endAt: inHours(3), skillTitle: 'Guitar' }, 'bob');
      expect(res).toMatchObject({ ownerId: 'bob', status: 'available', skillTitle: 'Guitar' });
    });
    it('must start in the future', async () => {
      await expect(service.create({ startAt: inHours(-1), endAt: inHours(1) }, 'bob')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('end must be after start, at least 15 min, at most 8 h', async () => {
      await expect(service.create({ startAt: inHours(3), endAt: inHours(2) }, 'bob')).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.create({ startAt: inHours(2), endAt: new Date(Date.now() + 2.1 * 3600_000).toISOString() }, 'bob')).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.create({ startAt: inHours(2), endAt: inHours(11) }, 'bob')).rejects.toBeInstanceOf(BadRequestException);
    });
    it('409 when it overlaps another slot of mine', async () => {
      model.exists.mockResolvedValue({ _id: 'x' });
      await expect(service.create({ startAt: inHours(2), endAt: inHours(3) }, 'bob')).rejects.toBeInstanceOf(ConflictException);
      expect(model.create).not.toHaveBeenCalled();
    });
  });

  describe('edit / delete', () => {
    it('only the owner can edit', async () => {
      model.findById.mockResolvedValue(doc());
      await expect(service.update(ID, { note: 'x' }, 'alice')).rejects.toBeInstanceOf(ForbiddenException);
    });
    it('a reserved slot cannot be edited or deleted', async () => {
      model.findById.mockResolvedValue(doc({ status: 'reserved' }));
      await expect(service.update(ID, { note: 'x' }, 'bob')).rejects.toBeInstanceOf(ConflictException);
      await expect(service.remove(ID, 'bob')).rejects.toBeInstanceOf(ConflictException);
    });
    it('edits the note and deletes an available slot', async () => {
      const d = doc();
      model.findById.mockResolvedValue(d);
      await service.update(ID, { note: 'new' }, 'bob');
      expect(d.save).toHaveBeenCalled();
      expect((d as any).note).toBe('new');
      await expect(service.remove(ID, 'bob')).resolves.toEqual({ deleted: true });
      expect(d.deleteOne).toHaveBeenCalled();
    });
    it('404 for a missing slot', async () => {
      model.findById.mockResolvedValue(null);
      await expect(service.remove(ID, 'bob')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('check availability', () => {
    it('available only when free and in the future', async () => {
      model.findById.mockReturnValue(lean(doc()));
      expect((await service.check(ID)).available).toBe(true);
      model.findById.mockReturnValue(lean(doc({ status: 'reserved' })));
      expect((await service.check(ID)).available).toBe(false);
      model.findById.mockReturnValue(lean(doc({ startAt: new Date(Date.now() - 1000) })));
      expect((await service.check(ID)).available).toBe(false);
    });
  });

  describe('reserve / release', () => {
    it('reserves atomically (status: available is in the filter)', async () => {
      model.findOneAndUpdate.mockReturnValue(lean({ _id: ID, status: 'reserved', bookingId: 'b1' }));
      await service.reserve(ID, 'b1');
      expect(model.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: ID, status: 'available' });
    });
    it('409 when somebody else reserved it first, OK when it is the same booking (webhook retry)', async () => {
      model.findOneAndUpdate.mockReturnValue(lean(null));
      model.findById.mockReturnValue(lean({ _id: ID, status: 'reserved', bookingId: 'b1' }));
      await expect(service.reserve(ID, 'b2')).rejects.toBeInstanceOf(ConflictException);
      await expect(service.reserve(ID, 'b1')).resolves.toMatchObject({ bookingId: 'b1' });
    });
    it('release only frees the slot reserved by that booking', async () => {
      model.findOneAndUpdate.mockReturnValue(lean({ _id: ID, status: 'available' }));
      await service.release(ID, 'b1');
      expect(model.findOneAndUpdate.mock.calls[0][0]).toEqual({ _id: ID, status: 'reserved', bookingId: 'b1' });
    });
    it('the owner cannot free a slot that a booking reserved', async () => {
      model.findById.mockResolvedValue(doc({ status: 'reserved', bookingId: 'b1' }));
      await expect(service.releaseByOwner(ID, 'bob')).rejects.toBeInstanceOf(ConflictException);
    });
    it('only the owner can block a slot by hand', async () => {
      model.findById.mockResolvedValue(doc());
      await expect(service.reserveByOwner(ID, 'alice')).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('webhook', () => {
    it('booking.created reserves the slot', async () => {
      model.findOneAndUpdate.mockReturnValue(lean({ _id: ID, status: 'reserved' }));
      await service.handleBookingWebhook({ event: 'booking.created', bookingId: 'b1', slotId: ID });
      expect(model.findOneAndUpdate.mock.calls[0][1]).toMatchObject({ status: 'reserved', bookingId: 'b1' });
    });
    it('booking.cancelled frees the slot', async () => {
      model.findOneAndUpdate.mockReturnValue(lean({ _id: ID, status: 'available' }));
      await service.handleBookingWebhook({ event: 'booking.cancelled', bookingId: 'b1', slotId: ID });
      expect(model.findOneAndUpdate.mock.calls[0][1]).toMatchObject({ status: 'available' });
    });
    it('booking.rescheduled reserves the new slot, then frees the old one', async () => {
      model.findOneAndUpdate.mockReturnValue(lean({ _id: ID }));
      await service.handleBookingWebhook({ event: 'booking.rescheduled', bookingId: 'b1', slotId: ID, previousSlotId: OTHER });
      expect(model.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ _id: ID, status: 'available' });
      expect(model.findOneAndUpdate.mock.calls[1][0]).toMatchObject({ _id: OTHER, status: 'reserved', bookingId: 'b1' });
    });
    it('rescheduling to a taken slot fails and frees nothing', async () => {
      model.findOneAndUpdate.mockReturnValue(lean(null));
      model.findById.mockReturnValue(lean({ _id: ID, status: 'reserved', bookingId: 'other' }));
      await expect(service.handleBookingWebhook({ event: 'booking.rescheduled', bookingId: 'b1', slotId: ID, previousSlotId: OTHER })).rejects.toBeInstanceOf(ConflictException);
      expect(model.findOneAndUpdate).toHaveBeenCalledTimes(1);
    });
    it('booking.completed keeps the slot reserved', async () => {
      model.findById.mockReturnValue(lean({ _id: ID, status: 'reserved' }));
      await service.handleBookingWebhook({ event: 'booking.completed', bookingId: 'b1', slotId: ID });
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });
});
