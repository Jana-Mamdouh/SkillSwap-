import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Schema } from 'mongoose';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
const schema=new Schema({bookingId:{type:String,required:true},authorId:{type:String,required:true},userId:{type:String,required:true,index:true},rating:Number,comment:String},{timestamps:true}); schema.index({bookingId:1,authorId:1},{unique:true});
@Module({imports:[MongooseModule.forFeature([{name:'Review',schema}])],controllers:[ReviewsController],providers:[JwtAuthGuard,ReviewsService]}) export class FeatureModule {}
