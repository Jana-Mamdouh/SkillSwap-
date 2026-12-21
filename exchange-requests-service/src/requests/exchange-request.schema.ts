import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const REQUEST_STATUSES = ['pending', 'accepted', 'rejected', 'cancelled'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type ExchangeRequestDocument = HydratedDocument<ExchangeRequest>;

/** exchange_requests_db -> exchangerequests */
@Schema({ timestamps: true })
export class ExchangeRequest {
  /** the user who sends the request (token `sub`) */
  @Prop({ required: true, index: true }) fromUserId: string;
  /** the user who receives it = owner of the requested skill (taken from the Skills Service, never from the body) */
  @Prop({ required: true, index: true }) toUserId: string;
  /** the skill the sender wants to learn (an OFFERED skill of the receiver) */
  @Prop({ required: true }) requestedSkillId: string;
  @Prop({ required: true }) requestedSkillTitle: string;
  /** the skill the sender gives back (optional, an OFFERED skill of the sender) */
  @Prop() offeredSkillId?: string;
  @Prop() offeredSkillTitle?: string;
  @Prop({ trim: true, maxlength: 500, default: '' }) message: string;
  @Prop({ required: true, enum: REQUEST_STATUSES, default: 'pending', index: true }) status: RequestStatus;
  @Prop() respondedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const ExchangeRequestSchema = SchemaFactory.createForClass(ExchangeRequest);
ExchangeRequestSchema.index({ toUserId: 1, status: 1, updatedAt: -1 });
ExchangeRequestSchema.index({ fromUserId: 1, status: 1, updatedAt: -1 });
