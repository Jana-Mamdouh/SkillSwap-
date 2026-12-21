import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';

/** Pipe: rejects route params that are not valid MongoDB ObjectIds (400 instead of a Mongo cast error). */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!Types.ObjectId.isValid(value)) throw new BadRequestException(`"${value}" is not a valid id`);
    return value;
  }
}
