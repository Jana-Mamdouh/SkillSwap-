import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Programming' })
  @IsString() @IsNotEmpty() @MaxLength(60)
  name: string;

  @ApiProperty({ example: 'Programming and software development skills' })
  @IsString() @IsNotEmpty() @MaxLength(500)
  description: string;
}
