import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { BookingsService } from './bookings.service';

const ID = '507f1f77bcf86cd799439011';
const SLOT = '507f1f77bcf86cd799439012';
const SLOT2 = '507f1f77bcf86cd799439013';
const REQ = '507f1f77bcf86cd799439014';
const lean = <T>(v: T) => ({ lean: async () => v, sort: () => ({ lean: async () => v }) });
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const H = { 'x-user-id': 'alice' };

describe('BookingsService', () => {
  let model: any;
  let availability: { getSlot: jest.Mock; sendWebhook: jest.Mock };
  let requests: { getRequest: jest.Mock };
  let service: BookingsService;

  const slot = (o: any = {}) => ({ _id: SLOT, ownerId: 'bob', status: 'available', startAt: inHours(2), endAt: inHours(3), skillTitle: 'Guitar', ...o });
  const booking = (o: any = {}) => ({
    _id: ID, learnerId: 'alice', providerId: 'bob', slotId: SLOT, status: 'scheduled', rescheduleCount: 0, startAt: new Date(inHours(2)), endAt: new Date(inHours(3)),
    save: jest.fn(async function (this: any) { return this; }), deleteOne: jest.fn(), toObject() { return { ...this }; }, ...o,
  });

  beforeEach(() => {
    model = {
      create: jest.fn(async (d) => booking(d)),
      exists: jest.fn(async () => null),
      find: jest.fn(),
      findById: jest.fn(),
    };
    availability = { getSlot: jest.fn(async () => slot()), sendWebhook: jest.fn(async () => undefined) };
    requests = { getRequest: jest.fn() };
    service = new BookingsService(model, availability as any, requests as any);
  });

  describe('create', () => {
    it('books a free slot: provider = slot owner, duration computed, webhook booking.created sent', async () => {
      const res: any = await service.create({ slotId: SLOT }, 'alice', H);
      expect(res).toMatchObject({ learnerId: 'alice', providerId: 'bob', slotId: SLOT, durationMinutes: 60, skillTitle: 'Guitar', status: 'scheduled' });
      expect(availability.sendWebhook).toHaveBeenCalledWith({ event: 'booking.created', bookingId: ID, slotId: SLOT });
    });
    it('cannot book my own slot', async () => {
      availability.getSlot.mockResolvedValue(slot({ ownerId: 'alice' }));
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(BadRequestException);
    });
    it('409 when the slot is reserved or already started', async () => {
      availability.getSlot.mockResolvedValue(slot({ status: 'reserved' }));
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
      availability.getSlot.mockResolvedValue(slot({ startAt: inHours(-1) }));
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
    });
    it('409 when I already have a session at that time', async () => {
      model.exists.mockResolvedValue({ _id: 'x' });
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
      expect(model.create).not.toHaveBeenCalled();
    });
    it('removes the booking again when the webhook says the slot was just taken (409)', async () => {
      const b = booking();
      model.create.mockResolvedValue(b);
      availability.sendWebhook.mockRejectedValue(new ConflictException('taken'));
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
      expect(b.deleteOne).toHaveBeenCalled();
    });
    it('Availability Service down -> 503 and no booking is kept', async () => {
      const b = booking();
      model.create.mockResolvedValue(b);
      availability.sendWebhook.mockRejectedValue(new ServiceUnavailableException());
      await expect(service.create({ slotId: SLOT }, 'alice', H)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(b.deleteOne).toHaveBeenCalled();
    });
  });

  describe('exchange request integration (Person 2)', () => {
    const accepted = (o: any = {}) => ({ _id: REQ, fromUserId: 'alice', toUserId: 'bob', status: 'accepted', requestedSkillId: 'sk1', requestedSkillTitle: 'Guitar basics', ...o });
    it('links an accepted request between the two users and takes the skill from it', async () => {
      availability.getSlot.mockResolvedValue(slot({ skillTitle: undefined }));
      requests.getRequest.mockResolvedValue(accepted());
      const res: any = await service.create({ slotId: SLOT, exchangeRequestId: REQ }, 'alice', H);
      expect(res).toMatchObject({ exchangeRequestId: REQ, skillId: 'sk1', skillTitle: 'Guitar basics' });
      expect(requests.getRequest).toHaveBeenCalledWith(REQ, H);
    });
    it('the request must be accepted', async () => {
      requests.getRequest.mockResolvedValue(accepted({ status: 'pending' }));
      await expect(service.create({ slotId: SLOT, exchangeRequestId: REQ }, 'alice', H)).rejects.toBeInstanceOf(BadRequestException);
    });
    it('the request must be between me and the slot owner', async () => {
      requests.getRequest.mockResolvedValue(accepted({ toUserId: 'carol' }));
      await expect(service.create({ slotId: SLOT, exchangeRequestId: REQ }, 'alice', H)).rejects.toBeInstanceOf(BadRequestException);
    });
    it('errors of the other service are passed on', async () => {
      requests.getRequest.mockRejectedValue(new NotFoundException());
      await expect(service.create({ slotId: SLOT, exchangeRequestId: REQ }, 'alice', H)).rejects.toBeInstanceOf(NotFoundException);
      expect(model.create).not.toHaveBeenCalled();
    });
  });

  describe('view', () => {
    it('only the learner or the provider can see a booking', async () => {
      model.findById.mockReturnValue(lean(booking()));
      await expect(service.findOne(ID, 'alice')).resolves.toBeTruthy();
      await expect(service.findOne(ID, 'bob')).resolves.toBeTruthy();
      await expect(service.findOne(ID, 'carol')).rejects.toBeInstanceOf(ForbiddenException);
    });
    it('404 for a missing booking', async () => {
      model.findById.mockReturnValue(lean(null));
      await expect(service.findOne(ID, 'alice')).rejects.toBeInstanceOf(NotFoundException);
    });
    it('list / upcoming query both roles; upcoming = scheduled and not finished', async () => {
      model.find.mockReturnValue(lean([]));
      await service.list('alice', 'completed');
      expect(model.find.mock.calls[0][0]).toMatchObject({ $or: [{ learnerId: 'alice' }, { providerId: 'alice' }], status: 'completed' });
      await service.upcoming('alice');
      expect(model.find.mock.calls[1][0]).toMatchObject({ status: 'scheduled', endAt: { $gte: expect.any(Date) } });
    });
  });

  describe('reschedule', () => {
    it('moves to another free slot of the same provider and sends booking.rescheduled', async () => {
      const b = booking();
      model.findById.mockResolvedValue(b);
      availability.getSlot.mockResolvedValue(slot({ _id: SLOT2, startAt: inHours(5), endAt: inHours(6) }));
      const res: any = await service.reschedule(ID, SLOT2, 'alice', H);
      expect(availability.sendWebhook).toHaveBeenCalledWith({ event: 'booking.rescheduled', bookingId: ID, slotId: SLOT2, previousSlotId: SLOT });
      expect(res).toMatchObject({ slotId: SLOT2, rescheduleCount: 1 });
    });
    it('only the learner, only a scheduled booking, only the same provider, never the same slot', async () => {
      model.findById.mockResolvedValue(booking());
      await expect(service.reschedule(ID, SLOT2, 'bob', H)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.reschedule(ID, SLOT, 'alice', H)).rejects.toBeInstanceOf(BadRequestException);
      availability.getSlot.mockResolvedValue(slot({ _id: SLOT2, ownerId: 'carol' }));
      await expect(service.reschedule(ID, SLOT2, 'alice', H)).rejects.toBeInstanceOf(BadRequestException);
      model.findById.mockResolvedValue(booking({ status: 'cancelled' }));
      await expect(service.reschedule(ID, SLOT2, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
    });
    it('the booking does not change when the new slot is taken (webhook 409)', async () => {
      const b = booking();
      model.findById.mockResolvedValue(b);
      availability.getSlot.mockResolvedValue(slot({ _id: SLOT2 }));
      availability.sendWebhook.mockRejectedValue(new ConflictException());
      await expect(service.reschedule(ID, SLOT2, 'alice', H)).rejects.toBeInstanceOf(ConflictException);
      expect(b.save).not.toHaveBeenCalled();
      expect(b.slotId).toBe(SLOT);
    });
  });

  describe('cancel / complete', () => {
    it('either participant can cancel: webhook booking.cancelled, status + who + when saved', async () => {
      const b = booking();
      model.findById.mockResolvedValue(b);
      const res: any = await service.cancel(ID, 'bob');
      expect(availability.sendWebhook).toHaveBeenCalledWith({ event: 'booking.cancelled', bookingId: ID, slotId: SLOT });
      expect(res).toMatchObject({ status: 'cancelled', cancelledBy: 'bob' });
      expect(res.cancelledAt).toBeInstanceOf(Date);
    });
    it('the booking is not cancelled when the slot could not be freed (service down)', async () => {
      const b = booking();
      model.findById.mockResolvedValue(b);
      availability.sendWebhook.mockRejectedValue(new ServiceUnavailableException());
      await expect(service.cancel(ID, 'alice')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(b.status).toBe('scheduled');
    });
    it('a slot that no longer exists does not block the cancel', async () => {
      model.findById.mockResolvedValue(booking());
      availability.sendWebhook.mockRejectedValue(new NotFoundException());
      await expect(service.cancel(ID, 'alice')).resolves.toMatchObject({ status: 'cancelled' });
    });
    it('strangers cannot cancel or complete; a finished booking cannot change again', async () => {
      model.findById.mockResolvedValue(booking());
      await expect(service.cancel(ID, 'carol')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.complete(ID, 'carol')).rejects.toBeInstanceOf(ForbiddenException);
      model.findById.mockResolvedValue(booking({ status: 'completed' }));
      await expect(service.cancel(ID, 'alice')).rejects.toBeInstanceOf(ConflictException);
      await expect(service.complete(ID, 'alice')).rejects.toBeInstanceOf(ConflictException);
    });
    it('complete sets status + completedAt and still succeeds when the informational webhook fails', async () => {
      model.findById.mockResolvedValue(booking());
      availability.sendWebhook.mockRejectedValue(new ServiceUnavailableException());
      const res: any = await service.complete(ID, 'alice');
      expect(res.status).toBe('completed');
      expect(res.completedAt).toBeInstanceOf(Date);
    });
  });
});
