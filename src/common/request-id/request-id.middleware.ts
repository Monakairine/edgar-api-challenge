import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

// The server always creates the id: a client-supplied one would end up in the
// logs unchecked, and two clients could send the same value.
export function assignRequestId(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader(REQUEST_ID_HEADER, randomUUID());
  next();
}

export function getRequestId(response: Response): string {
  const requestId = response.getHeader(REQUEST_ID_HEADER);
  return typeof requestId === 'string' ? requestId : '';
}
