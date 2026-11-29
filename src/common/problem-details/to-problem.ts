import { STATUS_CODES } from 'node:http';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PROBLEM_STATUS, type ProblemCode } from './problem-codes';
import { type ParameterError, ProblemError } from './problem-error';

export interface Problem {
  type: 'about:blank';
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: ProblemCode;
  requestId: string;
  errors?: readonly ParameterError[];
}

export interface ProblemContext {
  instance: string;
  requestId: string;
}

interface ProblemDescription {
  code: ProblemCode;
  detail: string;
  errors?: readonly ParameterError[];
}

export function toProblem(
  exception: unknown,
  context: ProblemContext,
): Problem {
  const { code, detail, errors } = describe(exception);
  const status = PROBLEM_STATUS[code];
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Error',
    status,
    detail,
    instance: context.instance,
    code,
    requestId: context.requestId,
    ...(errors ? { errors } : {}),
  };
}

function describe(exception: unknown): ProblemDescription {
  if (exception instanceof ProblemError) {
    return {
      code: exception.code,
      detail: exception.message,
      errors: exception.errors,
    };
  }
  // Nest throws this when no route matches the method and path.
  if (exception instanceof NotFoundException) {
    return {
      code: 'ROUTE_NOT_FOUND',
      detail: 'No endpoint matches this method and path.',
    };
  }
  // Nest's Express adapter wraps the URIError that Express throws for a path
  // parameter with a malformed % escape.
  if (
    exception instanceof BadRequestException &&
    exception.cause instanceof URIError
  ) {
    return { code: 'INVALID_PATH', detail: "The path can't be decoded." };
  }
  return { code: 'INTERNAL_ERROR', detail: 'An unexpected error occurred.' };
}
