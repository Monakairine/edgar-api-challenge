import { Inject, Injectable } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { CLOCK, type Clock, RateLimiter } from './rate-limiter';
import { SecClient } from './sec-client';
import {
  SecForbiddenError,
  SecNotFoundError,
  SecRequestError,
  SecResponseError,
  SecUnavailableError,
} from './sec-errors';

export type Fetch = typeof globalThis.fetch;

// A function can't be its own injection token, so fetch gets this one.
export const FETCH = Symbol('FETCH');

const SUBMISSIONS_URL = 'https://data.sec.gov/submissions/';
const ATTEMPT_TIMEOUT_MS = 10_000;
// The waits before the second and the third attempt.
const RETRY_WAITS_MS = [1_000, 2_000];

@Injectable()
export class HttpSecClient implements SecClient {
  constructor(
    @Inject(FETCH) private readonly fetch: Fetch,
    private readonly config: AppConfig,
    private readonly limiter: RateLimiter,
    @Inject(CLOCK) private readonly clock: Clock,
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
    const response = await this.fetchWithRetries(url);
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

  // Retries network failures, timeouts and 5xx answers (K41). Every attempt
  // goes through the limiter, so retries count toward the rate limit.
  private async fetchWithRetries(url: string): Promise<Response> {
    const waits = [0, ...RETRY_WAITS_MS];
    let lastFailure: unknown;
    for (const wait of waits) {
      if (wait > 0) {
        await this.clock.sleep(wait);
      }
      try {
        const response = await this.limiter.schedule(() => this.attempt(url));
        if (response.status < 500) {
          return response;
        }
        lastFailure = new SecRequestError(
          `SEC answered ${response.status} for ${url}.`,
          response.status,
        );
      } catch (error) {
        if (!isTransient(error)) {
          throw error;
        }
        lastFailure = error;
      }
    }
    throw new SecUnavailableError(url, waits.length, lastFailure);
  }

  private attempt(url: string): Promise<Response> {
    return this.fetch(url, {
      headers: {
        'User-Agent': this.config.secUserAgent,
        'Accept-Encoding': 'gzip',
      },
      signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
    });
  }
}

// fetch reports a network failure as a TypeError, and AbortSignal.timeout as a
// TimeoutError. Any other error, such as the test setup's no-network guard,
// passes through unchanged. The check goes by name, because an error from
// another realm, such as Node's own fetch under Jest, fails instanceof.
function isTransient(error: unknown): boolean {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? error.name
      : undefined;
  return name === 'TypeError' || name === 'TimeoutError';
}

async function parseJson(response: Response, url: string): Promise<unknown> {
  try {
    const body: unknown = await response.json();
    return body;
  } catch {
    throw new SecResponseError(`SEC's response for ${url} isn't JSON.`);
  }
}
