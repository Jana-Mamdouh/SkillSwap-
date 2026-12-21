import { Controller, Get, Post, Patch, Delete, Body, Param, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { Public } from './common/decorators/public.decorator';
import { ReviewsService } from './reviews.service';
import { ReviewInput, EditInput } from './reviews.dto';
import { ParseObjectIdPipe } from './common/pipes/parse-object-id.pipe';
@Controller('reviews') @UseGuards(JwtAuthGuard)
export class ReviewsController {
 constructor(private readonly service:ReviewsService){}
 @Post() add(@Body() b:ReviewInput,@Req() r:any){return this.service.add(b,r);}
 @Get('mine') mine(@Req() r:any){return this.service.mine(r);}
 @Public() @Get('user/:id') list(@Param('id') id:string){return this.service.list(id);}
 @Public() @Get('user/:id/summary') summary(@Param('id') id:string){return this.service.summary(id);}
 @Patch(':id') edit(@Param('id',ParseObjectIdPipe) id:string,@Body() b:EditInput,@Req() r:any){return this.service.edit(id,b,r);}
 @Delete(':id') remove(@Param('id',ParseObjectIdPipe) id:string,@Req() r:any){return this.service.remove(id,r);}
}
