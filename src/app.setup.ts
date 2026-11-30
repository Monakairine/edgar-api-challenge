import type { INestApplication, NestApplicationOptions } from '@nestjs/common';
import { ProblemDetailsFilter } from './common/problem-details/problem-details.filter';
import { createQueryValidationPipe } from './common/query-validation';
import { assignRequestId } from './common/request-id/request-id.middleware';
import { logRequest } from './common/request-id/request-log.middleware';
import { setupOpenApi } from './openapi';

// Every endpoint is a GET, so the app doesn't parse request bodies, and a
// malformed body can't fail a request. A POST endpoint would turn parsing back
// on with app.useBodyParser('json') and add a 400 code for a malformed body.
export const APP_OPTIONS: NestApplicationOptions = { bodyParser: false };

export function configureApp(app: INestApplication): void {
  // First, so every response gets an id: unknown routes and errors included.
  app.use(assignRequestId);
  app.use(logRequest);
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(createQueryValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter());
  setupOpenApi(app);
}
