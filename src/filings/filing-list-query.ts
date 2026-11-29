import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateBy,
} from 'class-validator';
import { isCalendarDate } from './filing-filters';

function IsCalendarDate(): PropertyDecorator {
  return ValidateBy({
    name: 'isCalendarDate',
    validator: {
      validate: (value) => typeof value === 'string' && isCalendarDate(value),
      defaultMessage: (args) =>
        `${args?.property ?? 'The date'} must be a real date in YYYY-MM-DD format, such as 2026-01-31.`,
    },
  });
}

// Query values arrive as strings, and the pipe doesn't convert them. A
// repeated parameter arrives as an array, which fails each rule below.
export class FilingListQuery {
  // A blank value has no non-space character, so it fails the pattern.
  @IsOptional()
  @Matches(/\S/, { message: 'form must be one form type, such as 10-K.' })
  form?: string;

  @IsOptional()
  @IsCalendarDate()
  filingDateFrom?: string;

  @IsOptional()
  @IsCalendarDate()
  filingDateTo?: string;

  // Matching the text keeps "1e2", "0x10" and " 5" out, which a conversion to
  // a number would accept.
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
