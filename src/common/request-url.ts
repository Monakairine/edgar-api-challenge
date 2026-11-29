import type { Request } from 'express';

// request.path is relative to the router that matched, so it misses the /v1
// prefix. originalUrl keeps the full path and the query.
export function pathOf(request: Request): string {
  return request.originalUrl.split('?')[0] ?? request.originalUrl;
}

export function queryOf(request: Request): string {
  const start = request.originalUrl.indexOf('?');
  return start === -1 ? '' : request.originalUrl.slice(start + 1);
}
