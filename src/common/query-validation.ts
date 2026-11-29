import { ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import {
  BadRequestProblem,
  type ParameterError,
} from './problem-details/problem-error';

// Every endpoint is a GET whose only validated input is its query DTO, so every
// validation error is an INVALID_QUERY.
export function createQueryValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    exceptionFactory: (errors) =>
      new BadRequestProblem(
        'INVALID_QUERY',
        'One or more query parameters are invalid.',
        toParameterErrors(errors),
      ),
  });
}

export function toParameterErrors(
  errors: readonly ValidationError[],
): ParameterError[] {
  return errors.flatMap((error) =>
    Object.entries(error.constraints ?? {}).map(([constraint, message]) => ({
      parameter: error.property,
      message:
        constraint === 'whitelistValidation'
          ? `${error.property} isn't a parameter of this endpoint.`
          : message,
    })),
  );
}
