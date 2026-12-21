import { BadRequestException } from '@nestjs/common';
import { ParseObjectIdPipe } from './parse-object-id.pipe';

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();
  it('accepts a valid ObjectId', () => expect(pipe.transform('507f1f77bcf86cd799439011')).toBe('507f1f77bcf86cd799439011'));
  it('rejects an invalid id', () => expect(() => pipe.transform('abc')).toThrow(BadRequestException));
});
