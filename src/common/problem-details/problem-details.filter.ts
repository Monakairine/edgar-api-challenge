import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { errorFields } from '../../logger';
import { getRequestId } from '../request-id/request-id.middleware';
import { pathOf } from '../request-url';
import { type Problem, toProblem } from './to-problem';

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemDetails');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const problem = toProblem(exception, {
      instance: pathOf(request),
      requestId: getRequestId(response),
    });
    if (problem.status >= 500) {
      this.logServerError(problem, exception);
    }
    response
      .status(problem.status)
      .type('application/problem+json')
      .json(problem);
  }

  // A 4xx is the client's error, and the request log already records it.
  private logServerError(problem: Problem, exception: unknown): void {
    this.logger.error('request failed', {
      requestId: problem.requestId,
      code: problem.code,
      error: errorFields(exception),
    });
  }
}
