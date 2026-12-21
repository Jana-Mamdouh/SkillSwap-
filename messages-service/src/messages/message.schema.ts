import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MessageDocument = HydratedDocument<Message>;
export const MAX_MESSAGE_LENGTH = 2000;

/** messages_db -> messages  (text only: no files, voice or video) */
@Schema({ timestamps: true })
export class Message {
  @Prop({ required: true, index: true }) conversationId: string;
  @Prop({ required: true }) senderId: string;
  @Prop({ trim: true, maxlength: MAX_MESSAGE_LENGTH, default: '' }) content: string;
  /** the other participants at sending time — the users for whom this message counts as "unread" */
  @Prop({ type: [String], default: [] }) recipients: string[];
  /** users who have read it (the sender is added automatically) */
  @Prop({ type: [String], default: [] }) readBy: string[];
  /** soft delete: the bubble stays as "message deleted", the text is erased */
  @Prop({ default: false }) deleted: boolean;
  @Prop() deletedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ recipients: 1, deleted: 1 }); // unread count (readBy is filtered after: MongoDB cannot index two arrays together)
