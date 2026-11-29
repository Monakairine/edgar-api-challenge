import { Module } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { FETCH, type Fetch, HttpSecClient } from './http-sec-client';
import { CLOCK, type Clock, RateLimiter, systemClock } from './rate-limiter';
import { SecClient } from './sec-client';

// Looked up on each call, so the test setup's replacement for fetch applies
// even when this module was loaded first.
const globalFetch: Fetch = (input, init) => globalThis.fetch(input, init);

@Module({
  providers: [
    { provide: FETCH, useValue: globalFetch },
    { provide: CLOCK, useValue: systemClock },
    {
      provide: RateLimiter,
      useFactory: (config: AppConfig, clock: Clock) =>
        new RateLimiter(config.secMaxRequestsPerSecond, clock),
      inject: [AppConfig, CLOCK],
    },
    { provide: SecClient, useClass: HttpSecClient },
  ],
  exports: [SecClient],
})
export class SecModule {}
