import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateGoalDto } from './create-goal.dto';

/** Edit a goal: every field of CreateGoalDto is optional (milestones have their own endpoints). */
export class UpdateGoalDto extends PartialType(OmitType(CreateGoalDto, ['milestones'] as const)) {}
