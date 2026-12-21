import { IsInt, Min, Max, IsString, MaxLength, IsMongoId, MinLength } from 'class-validator';
export class UserIdDto { @IsString() @MinLength(1) id!: string; }
