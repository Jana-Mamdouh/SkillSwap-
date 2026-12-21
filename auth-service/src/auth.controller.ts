import { Body, Controller, Get, HttpCode, Post, Req, UseGuards, Header, HttpException, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RegisterDto, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  // Bound the memory and CPU cost of password verification per account identifier.
  private attempts=new Map<string,{count:number,until:number}>();
  constructor(private auth:AuthService) {}
  private throttle(email:string) {
    const now=Date.now();
    if(this.attempts.size>20000) for(const [k,v] of this.attempts) if(v.until<now) this.attempts.delete(k);
    if(this.attempts.size>20000) throw new HttpException('Try again later',HttpStatus.TOO_MANY_REQUESTS);
    const old=this.attempts.get(email);
    const a=old&&old.until>now?old:{count:0,until:now+60000};
    if(a.count>=10) throw new HttpException('Too many attempts. Try again in one minute.',HttpStatus.TOO_MANY_REQUESTS);
    a.count++; this.attempts.set(email,a);
  }
  @Post('register') @Header('Cache-Control','no-store') async register(@Body() b:RegisterDto) {this.throttle(b.email); return {success:true,data:await this.auth.register(b)};}
  @Post('login') @HttpCode(200) @Header('Cache-Control','no-store') async login(@Body() b:LoginDto) {this.throttle(b.email); return {success:true,data:await this.auth.login(b)};}
  @Get('me') @UseGuards(AuthGuard) @ApiBearerAuth() @Header('Cache-Control','no-store')
  async me(@Req() r:any) {return {success:true,data:await this.auth.me(r.user.sub)};}
}
