import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const BOOKING_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type BookingDocument = HydratedDocument<Booking>;

/** bookings_db -> bookings */
@Schema({ timestamps: true })
export class Booking {
  /** the user who booked (token `sub`) */
  @Prop({ required: true, index: true }) learnerId: string;
  /** the owner of the time slot (taken from the Availability Service, never from the body) */
  @Prop({ required: true, index: true }) providerId: string;
  @Prop({ required: true, index: true }) slotId: string;
  @Prop({ required: true }) startAt: Date;
  @Prop({ required: true }) endAt: Date;
  @Prop({ required: true }) durationMinutes: number;
  @Prop({ trim: true, maxlength: 100 }) skillTitle?: string;
  @Prop() skillId?: string;
  /** optional link to an ACCEPTED exchange request (Person 2) */
  @Prop() exchangeRequestId?: string;
  @Prop({ trim: true, maxlength: 500, default: '' }) notes: string;
  @Prop({ required: true, enum: BOOKING_STATUSES, default: 'scheduled', index: true }) status: BookingStatus;
  @Prop({ default: 0 }) rescheduleCount: number;
  @Prop() cancelledBy?: string;
  @Prop() cancelledAt?: Date;
  @Prop() completedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ learnerId: 1, status: 1, startAt: 1 });
BookingSchema.index({ providerId: 1, status: 1, startAt: 1 });
