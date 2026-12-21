import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type GoalProgressDocument = HydratedDocument<GoalProgress>;
export type ProgressEntryDocument = HydratedDocument<ProgressEntry>;

/** progress_tracking_db -> goalprogresses : the CURRENT progress of one goal of one user. */
@Schema({ timestamps: true })
export class GoalProgress {
  @Prop({ required: true }) userId: string;
  /** _id of the goal in the Learning Goals Service */
  @Prop({ required: true }) goalId: string;
  /** copies of the goal title / skill, so lists do not need the Goals Service */
  @Prop() goalTitle?: string;
  @Prop() skillTitle?: string;
  @Prop({ min: 0, max: 100, default: 0 }) percentage: number;
  @Prop({ type: [String], default: [] }) completedMilestoneIds: string[];
  @Prop({ default: 0 }) totalMilestones: number;
  @Prop({ default: 0 }) completedSessions: number;
  @Prop({ default: 0 }) totalMinutes: number;
  @Prop() lastActivityAt?: Date;
  @Prop() completedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const GoalProgressSchema = SchemaFactory.createForClass(GoalProgress);
GoalProgressSchema.index({ userId: 1, goalId: 1 }, { unique: true });

export const ENTRY_TYPES = ['note', 'percentage', 'milestone', 'session'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/** progress_tracking_db -> progressentries : the HISTORY (one row per change). */
@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class ProgressEntry {
  @Prop({ required: true }) userId: string;
  @Prop({ required: true }) goalId: string;
  @Prop({ required: true, enum: ENTRY_TYPES }) type: EntryType;
  @Prop({ trim: true, maxlength: 500, default: '' }) note: string;
  /** the goal's completion percentage right AFTER this change */
  @Prop({ min: 0, max: 100 }) percentage: number;
  @Prop() milestoneId?: string;
  @Prop() milestoneTitle?: string;
  /** set when the session comes from the Bookings Service (Person 3); unique per user so a session is never counted twice */
  @Prop() bookingId?: string;
  @Prop() minutes?: number;
  createdAt?: Date;
}
export const ProgressEntrySchema = SchemaFactory.createForClass(ProgressEntry);
ProgressEntrySchema.index({ userId: 1, goalId: 1, createdAt: -1 });
ProgressEntrySchema.index({ userId: 1, bookingId: 1 }, { unique: true, partialFilterExpression: { bookingId: { $type: 'string' } } });
