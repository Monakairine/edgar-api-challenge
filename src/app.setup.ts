import type { INestApplication } from '@nestjs/common';
import { assignRequestId } from './common/request-id/request-id.middleware';

export function configureApp(app: INestApplication): void {
  // First, so every response gets an id: unknown routes and errors included.
  app.use(assignRequestId);
  app.setGlobalPrefix('v1');
}
