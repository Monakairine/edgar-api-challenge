import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getRequestId } from '../request-id/request-id.middleware';
import { toProblem } from './to-problem';

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const problem = toProblem(exception, {
      instance: pathOf(request),
      requestId: getRequestId(response),
    });
    response
      .status(problem.status)
      .type('application/problem+json')
      .json(problem);
  }
}

// request.path is relative to the router that matched, so it misses the /v1
// prefix. originalUrl keeps the full path, plus the query string to drop.
function pathOf(request: Request): string {
  return request.originalUrl.split('?')[0] ?? request.originalUrl;
}
