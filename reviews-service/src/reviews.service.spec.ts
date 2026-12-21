import { ReviewsService } from './reviews.service';
import { validate } from 'class-validator';
import { ReviewInput } from './reviews.dto';
import { ParseObjectIdPipe } from './common/pipes/parse-object-id.pipe';
describe('Reviews',()=>{
 it('calculates average and five-star count',async()=>{const db:any={find:()=>({lean:async()=>[{rating:5},{rating:4}]})};expect(await new ReviewsService(db).summary('alice')).toMatchObject({averageRating:4.5,count:2,fiveStarCount:1});});
 it('rejects rating six',async()=>{const dto=Object.assign(new ReviewInput(),{bookingId:'507f1f77bcf86cd799439011',rating:6,comment:'test'});expect((await validate(dto)).some(x=>x.property==='rating')).toBe(true);});
 it('rejects invalid object id',()=>expect(()=>new ParseObjectIdPipe().transform('bad')).toThrow());
 it('rejects scheduled session',async()=>{const spy=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({status:'scheduled',learnerId:'alice',providerId:'bob'})));try{await expect(new ReviewsService({} as any).add({bookingId:'507f1f77bcf86cd799439011',rating:5,comment:'test'},{user:{sub:'alice'},headers:{}})).rejects.toThrow('Completed participant');}finally{spy.mockRestore();}});
});
