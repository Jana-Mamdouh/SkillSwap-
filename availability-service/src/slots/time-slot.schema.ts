import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const SLOT_STATUSES = ['available', 'reserved'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];
export type TimeSlotDocument = HydratedDocument<TimeSlot>;

/** availability_db -> timeslots */
@Schema({ timestamps: true })
export class TimeSlot {
  /** the user who offers the time (token `sub`) */
  @Prop({ required: true, index: true }) ownerId: string;
  @Prop({ required: true }) startAt: Date;
  @Prop({ required: true }) endAt: Date;
  /** what the owner will teach in this slot (free text, optional) */
  @Prop({ trim: true, maxlength: 100 }) skillTitle?: string;
  @Prop({ trim: true, maxlength: 300 }) note?: string;
  @Prop({ required: true, enum: SLOT_STATUSES, default: 'available' }) status: SlotStatus;
  /** set when the slot is reserved by a booking (empty when the owner blocked it by hand) */
  @Prop() bookingId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
export const TimeSlotSchema = SchemaFactory.createForClass(TimeSlot);
TimeSlotSchema.index({ ownerId: 1, startAt: 1 });
TimeSlotSchema.index({ status: 1, startAt: 1 });
