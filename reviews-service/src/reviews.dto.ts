import { IsInt, Min, Max, IsString, MaxLength, IsMongoId, MinLength } from 'class-validator';
export class ReviewInput { @IsMongoId() bookingId!:string; @IsInt() @Min(1) @Max(5) rating!:number; @IsString() @MaxLength(500) comment!:string; }
export class EditInput { @IsInt() @Min(1) @Max(5) rating!:number; @IsString() @MaxLength(500) comment!:string; }
