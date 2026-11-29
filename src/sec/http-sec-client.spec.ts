import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FakeClock } from '../../test/fakes/fake-clock';
import type { AppConfig } from '../config/config';
import { type Fetch, HttpSecClient } from './http-sec-client';
import { RateLimiter } from './rate-limiter';
import {
  SecForbiddenError,
  SecNotFoundError,
  SecRequestError,
  SecResponseError,
  SecUnavailableError,
} from './sec-errors';

const config: AppConfig = {
  secUserAgent: 'Test Client test@example.com',
  secMaxRequestsPerSecond: 5,
  port: 3000,
};

const APPLE_URL = 'https://data.sec.gov/submissions/CIK0000320193.json';

type Answer = { status: number; body?: string } | { reject: Error };

function savedBody(fileName: string): string {
  return readFileSync(
    resolve(__dirname, '../../test/fixtures/sec', fileName),
    'utf8',
  );
}

// The fake fetch gives the answers in turn, and repeats the last one.
function clientAnswering(...answers: Answer[]) {
  const clock = new FakeClock();
  const limiter = new RateLimiter(config.secMaxRequestsPerSecond, clock);
  const fetchTimes: number[] = [];
  const fetch = jest.fn<ReturnType<Fetch>, Parameters<Fetch>>(() => {
    fetchTimes.push(clock.now());
    const answer = answers[Math.min(fetchTimes.length, answers.length) - 1];
    if (answer && 'reject' in answer) {
      return Promise.reject(answer.reject);
    }
    return Promise.resolve(
      new Response(answer?.body ?? '{}', { status: answer?.status ?? 200 }),
    );
  });
  return {
    clock,
    fetch,
    fetchTimes,
    limiter,
    client: new HttpSecClient(fetch, config, limiter, clock),
  };
}

describe('HttpSecClient', () => {
  it('sends each request through the limiter', async () => {
    const { fetchTimes, limiter, client } = clientAnswering({ status: 200 });
    const schedule = jest.spyOn(limiter, 'schedule');

    await client.getSubmissions('320193');
    await client.getSubmissionsPage('CIK0000320193-submissions-001.json');

    expect(schedule).toHaveBeenCalledTimes(2);
    expect(fetchTimes).toEqual([0, 200]);
  });

  it('requests the 10-digit padded URL for CIK 320193', async () => {
    const { fetch, client } = clientAnswering({ status: 200 });

    await client.getSubmissions('320193');

    expect(fetch.mock.calls[0]?.[0]).toBe(APPLE_URL);
  });

  it('requests an older page by its file name', async () => {
    const { fetch, client } = clientAnswering({ status: 200 });

    await client.getSubmissionsPage('CIK0000320193-submissions-001.json');

    expect(fetch.mock.calls[0]?.[0]).toBe(
      'https://data.sec.gov/submissions/CIK0000320193-submissions-001.json',
    );
  });

  it('sends the configured User-Agent and asks for gzip', async () => {
    const { fetch, client } = clientAnswering({ status: 200 });

    await client.getSubmissions('320193');

    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({
      'User-Agent': 'Test Client test@example.com',
      'Accept-Encoding': 'gzip',
    });
  });

  it('gives each attempt its own timeout signal', async () => {
    const { fetch, client } = clientAnswering({ status: 200 });

    await client.getSubmissions('320193');

    expect(fetch.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns the parsed body of a 200', async () => {
    const { client } = clientAnswering({
      status: 200,
      body: '{"cik":"0000320193"}',
    });

    await expect(client.getSubmissions('320193')).resolves.toEqual({
      cik: '0000320193',
    });
  });

  it("maps a 404 with SEC's XML body to SecNotFoundError", async () => {
    const { client } = clientAnswering({
      status: 404,
      body: savedBody('not-found-no-such-key.xml'),
    });

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecNotFoundError,
    );
  });

  it('maps a 403 to SecForbiddenError', async () => {
    const { client } = clientAnswering({
      status: 403,
      body: savedBody('forbidden-undeclared-user-agent.html'),
    });

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecForbiddenError,
    );
  });

  it('maps a non-JSON 200 to SecResponseError', async () => {
    const { client } = clientAnswering({
      status: 200,
      body: '<html>not json</html>',
    });

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecResponseError,
    );
  });

  it('maps any other status to SecRequestError, which carries the status', async () => {
    const { fetch, client } = clientAnswering({ status: 429 });

    await expect(client.getSubmissions('320193')).rejects.toMatchObject({
      constructor: SecRequestError,
      status: 429,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  describe('retries', () => {
    it('succeeds on attempt 3 after two 503s', async () => {
      const { fetch, client } = clientAnswering(
        { status: 503 },
        { status: 503 },
        { status: 200, body: '{"ok":true}' },
      );

      await expect(client.getSubmissions('320193')).resolves.toEqual({
        ok: true,
      });
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('throws SecUnavailableError after 3 failed attempts', async () => {
      const { fetch, client } = clientAnswering({ status: 503 });

      await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
        SecUnavailableError,
      );
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('SecUnavailableError carries the URL, the attempts and the last cause', async () => {
      const { client } = clientAnswering({ status: 500 }, { status: 502 });

      const error = await client
        .getSubmissions('320193')
        .catch((thrown: unknown) => thrown);

      expect(error).toMatchObject({ url: APPLE_URL, attempts: 3 });
      expect((error as Error).cause).toMatchObject({
        constructor: SecRequestError,
        status: 502,
      });
    });

    it('retries a network TypeError', async () => {
      const { fetch, client } = clientAnswering(
        { reject: new TypeError('fetch failed') },
        {
          status: 200,
        },
      );

      await expect(client.getSubmissions('320193')).resolves.toEqual({});
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('retries a TimeoutError', async () => {
      // A rejected fake, because AbortSignal.timeout may not follow fake time.
      const { fetch, client } = clientAnswering(
        {
          reject: new DOMException('The operation timed out.', 'TimeoutError'),
        },
        { status: 200 },
      );

      await expect(client.getSubmissions('320193')).resolves.toEqual({});
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("does not retry another thrown error, such as the no-network guard's", async () => {
      const guardError = new Error('Tests must not call the network.');
      const { fetch, client } = clientAnswering({ reject: guardError });

      await expect(client.getSubmissions('320193')).rejects.toBe(guardError);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([403, 404])('does not retry a %i', async (status) => {
      const { fetch, client } = clientAnswering({ status });

      await expect(client.getSubmissions('320193')).rejects.toBeDefined();
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('waits 1 s, then 2 s', async () => {
      const { clock, fetchTimes, client } = clientAnswering({ status: 503 });

      await client.getSubmissions('320193').catch(() => undefined);

      expect(clock.sleeps).toEqual([1000, 2000]);
      expect(fetchTimes).toEqual([0, 1000, 3000]);
    });

    it('counts retries toward the rate limit', async () => {
      const { limiter, client } = clientAnswering({ status: 503 });
      const schedule = jest.spyOn(limiter, 'schedule');

      await client.getSubmissions('320193').catch(() => undefined);

      expect(schedule).toHaveBeenCalledTimes(3);
    });
  });
});
