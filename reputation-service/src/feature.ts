import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Schema } from 'mongoose';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ReputationController } from './reputation.controller';
import { ReputationService } from './reputation.service';
const schema=new Schema({userId:{type:String,unique:true,required:true},points:Number,level:String,badges:[String],history:[{key:String,action:String,points:Number}]},{timestamps:true});
@Module({imports:[MongooseModule.forFeature([{name:'Reputation',schema}])],controllers:[ReputationController],providers:[JwtAuthGuard,ReputationService]}) export class FeatureModule {}
