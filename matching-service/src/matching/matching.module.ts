import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { SkillsClientModule } from '../skills-client/skills-client.module';
import { Match, MatchSchema } from './match.schema';
import { MatchingController } from './matching.controller';
import { MatchingService } from './matching.service';

@Module({
  imports: [ConfigModule, SkillsClientModule, MongooseModule.forFeature([{ name: Match.name, schema: MatchSchema }])],
  controllers: [MatchingController],
  providers: [MatchingService, JwtAuthGuard, ResponseInterceptor],
})
export class MatchingModule {}
