import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Internal: sent by the Messages Service after every new message (updates the preview + sort order). */
export class ActivityDto {
  @ApiProperty() @IsString() @IsNotEmpty() messageId: string;
  @ApiProperty() @IsString() @IsNotEmpty() senderId: string;
  @ApiProperty() @IsString() @MaxLength(2000) text: string;
  @ApiProperty() @IsISO8601() at: string;
}
