import { Injectable, BadRequestException, NotFoundException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
const me = (r:any):string => r.user.sub;
const headers = (r:any):Record<string,string> => r.headers.authorization ? {authorization:r.headers.authorization} : {'x-user-id':me(r)};
async function upstream(url:string,r:any){ let res:Response; try {res=await fetch(url,{headers:headers(r),signal:AbortSignal.timeout(5000)});} catch {throw new ServiceUnavailableException('Upstream unavailable');} if(!res.ok) throw new BadRequestException('Unable to verify source'); const b=await res.json(); return b.data ?? b; }
@Injectable()
export class ReputationService {
 constructor(@InjectModel('Reputation') private db:Model<any>){}
async sync(r:any){const userId=me(r);const bookings=await upstream(`${process.env.BOOKINGS_SERVICE_URL||'http://localhost:3007'}/bookings?status=completed`,r);const reviews=await upstream(`${process.env.REVIEWS_SERVICE_URL||'http://localhost:3009'}/reviews/user/${encodeURIComponent(userId)}`,r);const sessions=bookings.filter((x:any)=>x.status==='completed'&&[x.learnerId,x.providerId].includes(userId));const history=sessions.map((x:any)=>({key:String(x._id),action:'Completed session',points:10}));for(const x of reviews.filter((x:any)=>x.rating===5))history.push({key:String(x._id),action:'Five-star review',points:5});if(sessions.length>=5)history.push({key:'five-sessions',action:'Five sessions milestone',points:20});const points=history.reduce((a:number,b:any)=>a+b.points,0);const badges=[...(sessions.length>=5?['Dedicated learner']:[]),...(reviews.some((x:any)=>x.rating===5)?['Five-star mentor']:[])];return this.db.findOneAndUpdate({userId},{$set:{points,history,badges,level:points>=100?'Expert':points>=50?'Advanced':'Beginner'}},{upsert:true,new:true});}
leaderboard(){return this.db.find().sort({points:-1,userId:1}).limit(50).select('-history').lean();}
async profile(userId:string){return await this.db.findOne({userId}).lean()||{userId,points:0,level:'Beginner',badges:[],history:[]};}
}
