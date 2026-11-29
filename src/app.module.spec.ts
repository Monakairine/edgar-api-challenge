import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { AppConfig } from './config/config';

it('provides the config passed to AppModule.forRoot', async () => {
  const config: AppConfig = {
    secUserAgent: 'Test Client test@example.com',
    secMaxRequestsPerSecond: 5,
    port: 3000,
  };

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(config)],
  }).compile();

  expect(moduleRef.get(AppConfig)).toBe(config);
});
