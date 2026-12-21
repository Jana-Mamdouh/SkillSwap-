import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type MatchDocument = HydratedDocument<Match>;

/**
 * matching_db -> matches
 * Latest computed snapshot of "user X matches user Y". It is rewritten every time the user opens My Matches,
 * and is used as a fallback (marked `stale`) when the Skills Service is down.
 */
@Schema({ timestamps: true })
export class Match {
  @Prop({ required: true, index: true }) userId: string;
  @Prop({ required: true }) partnerId: string;
  @Prop({ required: true, min: 0, max: 100 }) score: number;
  @Prop({ required: true }) isMutual: boolean;
  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] }) theyOffer: Record<string, any>[];
  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] }) iOffer: Record<string, any>[];
  @Prop({ required: true }) computedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
export const MatchSchema = SchemaFactory.createForClass(Match);
MatchSchema.index({ userId: 1, partnerId: 1 }, { unique: true });
MatchSchema.index({ userId: 1, score: -1 });
