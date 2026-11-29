import type { ProblemCode } from './problem-codes';

export interface ParameterError {
  parameter: string;
  message: string;
}

type BadRequestCode =
  'INVALID_QUERY' | 'INVALID_ACCESSION_NUMBER' | 'INVALID_PATH';
type NotFoundCode = 'TICKER_NOT_FOUND' | 'FILING_NOT_FOUND' | 'ROUTE_NOT_FOUND';

export abstract class ProblemError extends Error {
  protected constructor(
    readonly code: ProblemCode,
    detail: string,
    readonly errors?: readonly ParameterError[],
  ) {
    super(detail);
    this.name = new.target.name;
  }
}

export class BadRequestProblem extends ProblemError {
  constructor(
    code: BadRequestCode,
    detail: string,
    errors?: readonly ParameterError[],
  ) {
    super(code, detail, errors);
  }
}

export class NotFoundProblem extends ProblemError {
  constructor(code: NotFoundCode, detail: string) {
    super(code, detail);
  }
}
