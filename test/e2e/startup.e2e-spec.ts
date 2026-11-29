import { FixtureSecClient } from '../fakes/fixture-sec-client';
import { createTestApp } from './create-test-app';

type LogEntry = Record<string, unknown>;

describe('startup', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('the app does not start when a page is missing', async () => {
    const secClient = new FixtureSecClient([
      'CIK0000886982-submissions-039.json',
    ]);

    await expect(createTestApp({ secClient })).rejects.toThrow(
      "Couldn't load CIK0000886982-submissions-039.json for CIK 886982",
    );
  });

  it('logs the number of companies and filings after loading', async () => {
    const output: string[] = [];
    jest
      .spyOn(process.stdout, 'write')
      .mockImplementation((chunk: string | Uint8Array) => {
        output.push(String(chunk));
        return true;
      });

    const app = await createTestApp({
      logLevels: ['log', 'warn', 'error', 'fatal'],
    });
    await app.close();

    const entries = output
      .flatMap((chunk) => chunk.split('\n'))
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as LogEntry)
      .filter((entry) => entry.context === 'FilingStore');

    expect(entries).toEqual([
      expect.objectContaining({
        message: 'Loaded the filings',
        companies: 6,
        filings: 113_738,
        durationMs: expect.any(Number) as number,
      }),
    ]);
  });
});
