import { Controller, Get, Post, Patch, Delete, Body, Param, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { Public } from './common/decorators/public.decorator';
import { ReputationService } from './reputation.service';
import { UserIdDto } from './reputation.dto';
@Controller('reputation') @UseGuards(JwtAuthGuard)
export class ReputationController {
 constructor(private readonly service:ReputationService){}
 @Post('sync') sync(@Req() r:any){return this.service.sync(r);}
 @Public() @Get('leaderboard') leaderboard(){return this.service.leaderboard();}
 @Public() @Get('user/:id') profile(@Param() params:UserIdDto){return this.service.profile(params.id);}
}
