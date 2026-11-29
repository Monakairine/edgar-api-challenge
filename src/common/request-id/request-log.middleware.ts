import { performance } from 'node:perf_hooks';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { pathOf, queryOf } from '../request-url';
import { getRequestId } from './request-id.middleware';

const logger = new Logger('Request');

// The query is logged in full because the API's parameters carry no personal
// data.
export function logRequest(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const start = performance.now();
  response.on('finish', () => {
    logger.log('request completed', {
      requestId: getRequestId(response),
      method: request.method,
      path: pathOf(request),
      query: queryOf(request),
      status: response.statusCode,
      durationMs: Math.round(performance.now() - start),
    });
  });
  next();
}
