import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

// Query values arrive as strings, and the pipe doesn't convert them. Matching
// the text keeps "1e2", "0x10" and " 5" out, which a conversion to a number
// would accept.
export class FilingListQuery {
  // An array (a repeated form) or a blank value fails the pattern too.
  @IsOptional()
  @Matches(/\S/, { message: 'form must be one form type, such as 10-K.' })
  form?: string;

  @IsOptional()
  @Matches(/^(100|[1-9][0-9]?)$/, {
    message: 'limit must be a whole number from 1 to 100.',
  })
  limit?: string;

  @IsOptional()
  @IsString({ message: 'cursor must be a single value.' })
  @IsNotEmpty({ message: 'cursor must not be empty.' })
  cursor?: string;
}
