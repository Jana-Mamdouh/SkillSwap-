import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { BookingsClientModule } from '../bookings-client/bookings-client.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { GoalsClientModule } from '../goals-client/goals-client.module';
import { ProgressEvents } from './progress-events.service';
import { ProgressController } from './progress.controller';
import { GoalProgress, GoalProgressSchema, ProgressEntry, ProgressEntrySchema } from './progress.schema';
import { ProgressService } from './progress.service';

@Module({
  imports: [
    ConfigModule,
    GoalsClientModule,
    BookingsClientModule,
    MongooseModule.forFeature([
      { name: GoalProgress.name, schema: GoalProgressSchema },
      { name: ProgressEntry.name, schema: ProgressEntrySchema },
    ]),
  ],
  controllers: [ProgressController],
  providers: [ProgressService, ProgressEvents, JwtAuthGuard, ResponseInterceptor],
})
export class ProgressModule {}
