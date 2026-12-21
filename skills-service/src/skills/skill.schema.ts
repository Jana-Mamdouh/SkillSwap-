import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
export const SKILL_TYPES = ['offered', 'wanted'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];
export type SkillType = (typeof SKILL_TYPES)[number];
export type SkillDocument = HydratedDocument<Skill>;

@Schema({ timestamps: true })
export class Skill {
  @Prop({ required: true, trim: true, maxlength: 80 }) title: string;
  @Prop({ required: true, trim: true, maxlength: 1000 }) description: string;
  @Prop({ required: true, index: true }) categoryId: string;
  @Prop({ required: true, index: true }) ownerId: string;
  @Prop({ required: true, enum: SKILL_LEVELS }) level: SkillLevel;
  @Prop({ required: true, enum: SKILL_TYPES, index: true }) type: SkillType;
  createdAt?: Date;
  updatedAt?: Date;
}
export const SkillSchema = SchemaFactory.createForClass(Skill);
SkillSchema.index({ createdAt: -1 });
