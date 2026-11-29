import type { INestApplication, LogLevel, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { APP_OPTIONS, configureApp } from '../../src/app.setup';
import type { AppConfig } from '../../src/config/config';
import { createLogger } from '../../src/logger';

export const testConfig: AppConfig = {
  secUserAgent: 'Test Client test@example.com',
  secMaxRequestsPerSecond: 5,
  port: 3000,
};

export interface TestAppOptions {
  extraModules?: Type[];
  // Tests use the production logger, but only print warnings and errors unless
  // they check the logs, so test output stays readable.
  logLevels?: LogLevel[];
}

export async function createTestApp(
  options: TestAppOptions = {},
): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(testConfig), ...(options.extraModules ?? [])],
  }).compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>({
    ...APP_OPTIONS,
    logger: createLogger(options.logLevels ?? ['warn', 'error', 'fatal']),
  });
  configureApp(app);
  await app.init();
  return app;
}
