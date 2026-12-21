import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const CONVERSATION_TYPES = ['direct', 'group'] as const;
export type ConversationType = (typeof CONVERSATION_TYPES)[number];
export type ConversationDocument = HydratedDocument<Conversation>;

@Schema({ _id: false })
export class LastMessage {
  @Prop({ required: true }) messageId: string;
  @Prop({ required: true }) senderId: string;
  /** short preview (first 120 chars) */
  @Prop({ required: true }) text: string;
  @Prop({ required: true }) at: Date;
}
const LastMessageSchema = SchemaFactory.createForClass(LastMessage);

/** conversations_db -> conversations */
@Schema({ timestamps: true })
export class Conversation {
  /** direct = the 2 users of an accepted exchange request; group = a titled discussion (can be public) */
  @Prop({ required: true, enum: CONVERSATION_TYPES }) type: ConversationType;
  @Prop({ trim: true, maxlength: 100 }) title?: string;
  @Prop({ trim: true, maxlength: 500, default: '' }) description: string;
  /** only group conversations can be public (listed on "Public Community Discussions", anyone can join) */
  @Prop({ default: false, index: true }) isPublic: boolean;
  @Prop({ type: [String], required: true, index: true }) participants: string[];
  /** creator = the only one who can add / remove OTHER participants of a group */
  @Prop({ required: true }) createdBy: string;
  /** integration with Person 2: the accepted exchange request this chat belongs to (one chat per request) */
  @Prop({ index: { unique: true, sparse: true } }) exchangeRequestId?: string;
  @Prop() skillTitle?: string;
  /** archive is PER USER: archiving hides the chat only for me */
  @Prop({ type: [String], default: [] }) archivedBy: string[];
  @Prop({ type: LastMessageSchema }) lastMessage?: LastMessage;
  @Prop({ default: () => new Date(), index: true }) lastActivityAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const ConversationSchema = SchemaFactory.createForClass(Conversation);
ConversationSchema.index({ participants: 1, lastActivityAt: -1 });
ConversationSchema.index({ isPublic: 1, lastActivityAt: -1 });
