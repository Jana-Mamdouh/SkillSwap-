import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as jwt from 'jsonwebtoken';
import { LoginDto, RegisterDto } from './auth.dto';
import { User, UserDocument } from './user.schema';
import { hashPassword, verifyPassword } from './password';

@Injectable()
export class AuthService {
  private readonly dummyHash='000000000000000000000000000000000000000000000000:'+'0'.repeat(128);
  constructor(@InjectModel(User.name) private users:Model<UserDocument>,private config:ConfigService) {}
  private profile(u:UserDocument) { return {id:String(u._id),name:u.name,email:u.email}; }
  private session(u:UserDocument) {
    return {token:jwt.sign({sub:String(u._id),name:u.name},this.config.getOrThrow<string>('JWT_SECRET'),{algorithm:'HS256',expiresIn:'8h'}),user:this.profile(u)};
  }
  async register(dto:RegisterDto) {
    const email=dto.email.toLowerCase().trim();
    try {
      const u=await this.users.create({email,name:dto.name,passwordHash:await hashPassword(dto.password)});
      return this.session(u);
    } catch(e:any) { if(e?.code===11000) throw new ConflictException('An account already exists for this email'); throw e; }
  }
  async login(dto:LoginDto) {
    const u=await this.users.findOne({email:dto.email.toLowerCase().trim()}).select('+passwordHash').exec();
    const valid=await verifyPassword(dto.password,u?.passwordHash ?? this.dummyHash);
    if(!u || !valid) throw new UnauthorizedException('Invalid email or password');
    return this.session(u);
  }
  async me(id:string) {
    if(!Types.ObjectId.isValid(id)) throw new UnauthorizedException('Invalid session');
    const u=await this.users.findById(id).exec();
    if(!u) throw new UnauthorizedException('Account no longer exists');
    return this.profile(u);
  }
}
