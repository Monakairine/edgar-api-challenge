import { Controller, Get, type INestApplication, Module } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

@Controller('test-only')
class TestOnlyController {
  @Get('unexpected')
  unexpected(): never {
    throw new Error('internal detail');
  }
}

@Module({ controllers: [TestOnlyController] })
class TestOnlyModule {}

type LogEntry = Record<string, unknown>;

describe('request log', () => {
  let app: INestApplication<App>;
  let output: string[];

  beforeAll(async () => {
    app = await createTestApp({
      extraModules: [TestOnlyModule],
      logLevels: ['log', 'warn', 'error', 'fatal'],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    output = [];
    const capture = (chunk: string | Uint8Array): boolean => {
      output.push(String(chunk));
      return true;
    };
    jest.spyOn(process.stdout, 'write').mockImplementation(capture);
    jest.spyOn(process.stderr, 'write').mockImplementation(capture);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function get(path: string): Promise<string> {
    const response = await request(app.getHttpServer()).get(path);
    return response.get('X-Request-Id') ?? '';
  }

  async function entriesFor(requestId: string): Promise<LogEntry[]> {
    // The request entry is written on the response's 'finish' event, which can
    // come just after supertest has the response.
    await new Promise((resolve) => setImmediate(resolve));
    return output
      .flatMap((chunk) => chunk.split('\n'))
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as LogEntry)
      .filter((entry) => entry.requestId === requestId);
  }

  it('logs one JSON entry per request with the id from the X-Request-Id header', async () => {
    const requestId = await get('/v1/unknown');

    const entries = await entriesFor(requestId);

    expect(requestId).not.toBe('');
    expect(entries.filter((entry) => entry.context === 'Request')).toHaveLength(
      1,
    );
  });

  it('logs method, path, query, status and durationMs at the top level', async () => {
    const [entry] = await entriesFor(await get('/v1/unknown?x=1'));

    expect(entry).toMatchObject({
      level: 'log',
      context: 'Request',
      message: 'request completed',
      method: 'GET',
      path: '/v1/unknown',
      query: 'x=1',
      status: 404,
    });
    expect(typeof entry?.durationMs).toBe('number');
    expect(typeof entry?.timestamp).toBe('number');
  });

  it('logs a 500 as an error entry with code, error.stack and the same request id', async () => {
    const entries = await entriesFor(await get('/v1/test-only/unexpected'));
    const errorEntry = entries.find((entry) => entry.level === 'error');

    expect(errorEntry).toMatchObject({
      context: 'ProblemDetails',
      message: 'request failed',
      code: 'INTERNAL_ERROR',
      error: {
        name: 'Error',
        message: 'internal detail',
        stack: expect.stringContaining('internal detail') as unknown,
      },
    });
    expect(entries.find((entry) => entry.context === 'Request')).toMatchObject({
      status: 500,
    });
  });

  it('logs a 404 without a stack', async () => {
    const entries = await entriesFor(await get('/v1/unknown'));

    expect(entries).toHaveLength(1);
    expect(JSON.stringify(entries)).not.toContain('stack');
  });
});
