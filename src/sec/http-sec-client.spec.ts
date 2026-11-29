import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppConfig } from '../config/config';
import { type Fetch, HttpSecClient } from './http-sec-client';
import {
  SecForbiddenError,
  SecNotFoundError,
  SecRequestError,
  SecResponseError,
} from './sec-errors';

const config: AppConfig = {
  secUserAgent: 'Test Client test@example.com',
  secMaxRequestsPerSecond: 5,
  port: 3000,
};

function savedBody(fileName: string): string {
  return readFileSync(
    resolve(__dirname, '../../test/fixtures/sec', fileName),
    'utf8',
  );
}

function clientAnswering(status: number, body: string) {
  const fetch = jest.fn<ReturnType<Fetch>, Parameters<Fetch>>(() =>
    Promise.resolve(new Response(body, { status })),
  );
  return { fetch, client: new HttpSecClient(fetch, config) };
}

describe('HttpSecClient', () => {
  it('requests the 10-digit padded URL for CIK 320193', async () => {
    const { fetch, client } = clientAnswering(200, '{}');

    await client.getSubmissions('320193');

    expect(fetch.mock.calls[0]?.[0]).toBe(
      'https://data.sec.gov/submissions/CIK0000320193.json',
    );
  });

  it('requests an older page by its file name', async () => {
    const { fetch, client } = clientAnswering(200, '{}');

    await client.getSubmissionsPage('CIK0000320193-submissions-001.json');

    expect(fetch.mock.calls[0]?.[0]).toBe(
      'https://data.sec.gov/submissions/CIK0000320193-submissions-001.json',
    );
  });

  it('sends the configured User-Agent and asks for gzip', async () => {
    const { fetch, client } = clientAnswering(200, '{}');

    await client.getSubmissions('320193');

    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({
      'User-Agent': 'Test Client test@example.com',
      'Accept-Encoding': 'gzip',
    });
  });

  it('returns the parsed body of a 200', async () => {
    const { client } = clientAnswering(200, '{"cik":"0000320193"}');

    await expect(client.getSubmissions('320193')).resolves.toEqual({
      cik: '0000320193',
    });
  });

  it("maps a 404 with SEC's XML body to SecNotFoundError", async () => {
    const { client } = clientAnswering(
      404,
      savedBody('not-found-no-such-key.xml'),
    );

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecNotFoundError,
    );
  });

  it('maps a 403 to SecForbiddenError', async () => {
    const { client } = clientAnswering(
      403,
      savedBody('forbidden-undeclared-user-agent.html'),
    );

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecForbiddenError,
    );
  });

  it('maps a non-JSON 200 to SecResponseError', async () => {
    const { client } = clientAnswering(200, '<html>not json</html>');

    await expect(client.getSubmissions('320193')).rejects.toBeInstanceOf(
      SecResponseError,
    );
  });

  it('maps any other status to SecRequestError, which carries the status', async () => {
    const { client } = clientAnswering(503, 'Service Unavailable');

    await expect(client.getSubmissions('320193')).rejects.toMatchObject({
      constructor: SecRequestError,
      status: 503,
    });
  });
});
