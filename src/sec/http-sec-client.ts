import { Inject, Injectable } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { RateLimiter } from './rate-limiter';
import { SecClient } from './sec-client';
import {
  SecForbiddenError,
  SecNotFoundError,
  SecRequestError,
  SecResponseError,
} from './sec-errors';

export type Fetch = typeof globalThis.fetch;

// A function can't be its own injection token, so fetch gets this one.
export const FETCH = Symbol('FETCH');

const SUBMISSIONS_URL = 'https://data.sec.gov/submissions/';

@Injectable()
export class HttpSecClient implements SecClient {
  constructor(
    @Inject(FETCH) private readonly fetch: Fetch,
    private readonly config: AppConfig,
    private readonly limiter: RateLimiter,
  ) {}

  getSubmissions(cik: string): Promise<unknown> {
    // data.sec.gov answers 404 unless the CIK has exactly 10 digits (K1).
    return this.getJson(`${SUBMISSIONS_URL}CIK${cik.padStart(10, '0')}.json`);
  }

  getSubmissionsPage(fileName: string): Promise<unknown> {
    return this.getJson(`${SUBMISSIONS_URL}${fileName}`);
  }

  // SEC's error bodies are XML or HTML, never JSON, so only the status code
  // decides what happened (K42).
  private async getJson(url: string): Promise<unknown> {
    const response = await this.limiter.schedule(() =>
      this.fetch(url, {
        headers: {
          'User-Agent': this.config.secUserAgent,
          'Accept-Encoding': 'gzip',
        },
      }),
    );
    switch (response.status) {
      case 200:
        return parseJson(response, url);
      case 404:
        throw new SecNotFoundError(`SEC has nothing at ${url}.`);
      case 403:
        throw new SecForbiddenError(`SEC refused the request for ${url}.`);
      default:
        throw new SecRequestError(
          `SEC answered ${response.status} for ${url}.`,
          response.status,
        );
    }
  }
}

async function parseJson(response: Response, url: string): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    throw new SecResponseError(`SEC's response for ${url} isn't JSON.`);
  }
}
