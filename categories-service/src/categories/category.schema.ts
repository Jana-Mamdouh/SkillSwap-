import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CategoryDocument = HydratedDocument<Category>;

@Schema({ timestamps: true })
export class Category {
  @Prop({ required: true, trim: true, unique: true, maxlength: 60 }) name: string;
  @Prop({ required: true, trim: true, maxlength: 500 }) description: string;
}
export const CategorySchema = SchemaFactory.createForClass(Category);
