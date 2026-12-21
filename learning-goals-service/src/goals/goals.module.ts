import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { ProgressClientModule } from '../progress-client/progress-client.module';
import { GoalsController } from './goals.controller';
import { GoalsService } from './goals.service';
import { LearningGoal, LearningGoalSchema } from './goal.schema';

@Module({
  imports: [ConfigModule, ProgressClientModule, MongooseModule.forFeature([{ name: LearningGoal.name, schema: LearningGoalSchema }])],
  controllers: [GoalsController],
  providers: [GoalsService, JwtAuthGuard, ResponseInterceptor],
})
export class GoalsModule {}
