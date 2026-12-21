import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class LoginDto {
  @ApiProperty({ example: 'learner@example.com' }) @Transform(({value}) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(254) email: string;
  @ApiProperty({ minLength: 10, maxLength: 128, format: 'password' }) @IsString() @Length(10, 128) password: string;
}
export class RegisterDto extends LoginDto {
  @ApiProperty({ example: 'SkillSwap Learner' }) @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(2, 80) name: string;
}
