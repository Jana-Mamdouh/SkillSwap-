import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const GOAL_STATUSES = ['active', 'completed', 'paused'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export type LearningGoalDocument = HydratedDocument<LearningGoal>;

/** A step of a goal (embedded in the goal). Whether it is DONE is stored by the Progress Tracking Service. */
@Schema()
export class Milestone {
  _id: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 120 }) title: string;
  @Prop({ default: 0 }) order: number;
}
export const MilestoneSchema = SchemaFactory.createForClass(Milestone);

/** learning_goals_db -> learninggoals */
@Schema({ timestamps: true })
export class LearningGoal {
  /** the learner (token `sub`) */
  @Prop({ required: true, index: true }) ownerId: string;
  @Prop({ required: true, trim: true, minlength: 3, maxlength: 120 }) title: string;
  @Prop({ trim: true, maxlength: 1000, default: '' }) description: string;
  /** name of the skill the user wants to learn (used to count completed Bookings and for "popular goals") */
  @Prop({ required: true, trim: true, maxlength: 80 }) skillTitle: string;
  /** optional link to a wanted skill in Person 1's Skills Service */
  @Prop() skillId?: string;
  @Prop() categoryId?: string;
  @Prop() targetDate?: Date;
  @Prop({ required: true, enum: GOAL_STATUSES, default: 'active', index: true }) status: GoalStatus;
  @Prop({ type: [MilestoneSchema], default: [] }) milestones: Types.DocumentArray<Milestone>;
  createdAt?: Date;
  updatedAt?: Date;
}
export const LearningGoalSchema = SchemaFactory.createForClass(LearningGoal);
LearningGoalSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
LearningGoalSchema.index({ skillTitle: 1 });
