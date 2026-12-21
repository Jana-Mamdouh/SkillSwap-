import { Injectable, BadRequestException, NotFoundException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReviewInput, EditInput } from './reviews.dto';
const me = (r:any):string => r.user.sub;
const headers = (r:any):Record<string,string> => r.headers.authorization ? {authorization:r.headers.authorization} : {'x-user-id':me(r)};
async function upstream(url:string,r:any){ let res:Response; try {res=await fetch(url,{headers:headers(r),signal:AbortSignal.timeout(5000)});} catch {throw new ServiceUnavailableException('Upstream unavailable');} if(!res.ok) throw new BadRequestException('Unable to verify source'); const b=await res.json(); return b.data ?? b; }
@Injectable()
export class ReviewsService {
 constructor(@InjectModel('Review') private db:Model<any>){}
async add(b:ReviewInput,r:any){const s=await upstream(`${process.env.BOOKINGS_SERVICE_URL || 'http://localhost:3007'}/bookings/${b.bookingId}`,r); const authorId=me(r); if(s.status!=='completed'||![s.learnerId,s.providerId].includes(authorId)) throw new BadRequestException('Completed participant session required'); const userId=s.learnerId===authorId?s.providerId:s.learnerId; if(userId===authorId) throw new BadRequestException('No self reviews'); try{return await this.db.create({...b,authorId,userId});}catch(e:any){if(e.code===11000)throw new ConflictException('Already reviewed');throw e;}}
mine(r:any){return this.db.find({authorId:me(r)}).lean();}
list(id:string){return this.db.find({userId:id}).sort({createdAt:-1}).lean();}
async summary(id:string){const rows=await this.db.find({userId:id}).lean();return {averageRating:rows.length?Math.round(rows.reduce((a,b)=>a+b.rating,0)/rows.length*10)/10:0,count:rows.length,totalReviews:rows.length,reviewCount:rows.length,fiveStarCount:rows.filter(x=>x.rating===5).length};}
async edit(id:string,b:EditInput,r:any){if(!Types.ObjectId.isValid(id))throw new BadRequestException('Invalid id');const x=await this.db.findOneAndUpdate({_id:id,authorId:me(r)},{$set:b},{new:true});if(!x)throw new NotFoundException();return x;}
async remove(id:string,r:any){if(!Types.ObjectId.isValid(id))throw new BadRequestException('Invalid id');const x=await this.db.findOneAndDelete({_id:id,authorId:me(r)});if(!x)throw new NotFoundException();return {deleted:true};}
}
