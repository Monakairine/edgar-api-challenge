import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { APP_OPTIONS, configureApp } from '../../src/app.setup';
import type { AppConfig } from '../../src/config/config';

export const testConfig: AppConfig = {
  secUserAgent: 'Test Client test@example.com',
  secMaxRequestsPerSecond: 5,
  port: 3000,
};

export interface TestAppOptions {
  extraModules?: Type[];
}

export async function createTestApp(
  options: TestAppOptions = {},
): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(testConfig), ...(options.extraModules ?? [])],
  }).compile();

  const app =
    moduleRef.createNestApplication<INestApplication<App>>(APP_OPTIONS);
  configureApp(app);
  await app.init();
  return app;
}
