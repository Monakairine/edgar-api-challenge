import { Test } from '@nestjs/testing';
import { AppConfigModule } from '../config/config.module';
import { FETCH, type Fetch, HttpSecClient } from './http-sec-client';
import { SecClient } from './sec-client';
import { SecModule } from './sec.module';

const config = {
  secUserAgent: 'Test Client test@example.com',
  secMaxRequestsPerSecond: 5,
  port: 3000,
};

it('calls the global fetch, so the no-network guard blocks it in tests', async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppConfigModule.forRoot(config), SecModule],
  }).compile();

  await expect(
    moduleRef.get(SecClient).getSubmissions('320193'),
  ).rejects.toThrow('Tests must not call the network');
});

it('binds SecClient to HttpSecClient', async () => {
  const fakeFetch = jest.fn<ReturnType<Fetch>, Parameters<Fetch>>(() =>
    Promise.resolve(new Response('{}', { status: 200 })),
  );
  const moduleRef = await Test.createTestingModule({
    imports: [AppConfigModule.forRoot(config), SecModule],
  })
    .overrideProvider(FETCH)
    .useValue(fakeFetch)
    .compile();

  const client = moduleRef.get(SecClient);
  await client.getSubmissions('320193');

  expect(client).toBeInstanceOf(HttpSecClient);
  expect(fakeFetch).toHaveBeenCalledTimes(1);
});
