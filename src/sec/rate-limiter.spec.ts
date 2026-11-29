import { FakeClock } from '../../test/fakes/fake-clock';
import { RateLimiter } from './rate-limiter';

async function startTimes(
  limiter: RateLimiter,
  clock: FakeClock,
  count: number,
): Promise<number[]> {
  const starts: number[] = [];
  await Promise.all(
    Array.from({ length: count }, () =>
      limiter.schedule(() => {
        starts.push(clock.now());
        return Promise.resolve();
      }),
    ),
  );
  return starts;
}

function mostStartsInAnySecond(starts: number[]): number {
  return Math.max(
    ...starts.map(
      (start) => starts.filter((s) => s >= start && s < start + 1000).length,
    ),
  );
}

describe('RateLimiter', () => {
  it('starts at most 5 requests in any second by default', async () => {
    const clock = new FakeClock();
    const starts = await startTimes(new RateLimiter(5, clock), clock, 12);

    expect(starts.slice(0, 3)).toEqual([0, 200, 400]);
    expect(mostStartsInAnySecond(starts)).toBe(5);
  });

  it('uses the configured limit', async () => {
    const clock = new FakeClock();
    const starts = await startTimes(new RateLimiter(10, clock), clock, 25);

    expect(starts.slice(0, 3)).toEqual([0, 100, 200]);
    expect(mostStartsInAnySecond(starts)).toBe(10);
  });

  it('keeps arrival order', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter(5, clock);
    const started: string[] = [];

    await Promise.all(
      ['first', 'second', 'third'].map((name) =>
        limiter.schedule(() => {
          started.push(name);
          return Promise.resolve();
        }),
      ),
    );

    expect(started).toEqual(['first', 'second', 'third']);
  });

  it('keeps pacing after a request fails', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter(5, clock);

    await expect(
      limiter.schedule(() => Promise.reject(new Error('failed'))),
    ).rejects.toThrow('failed');
    await limiter.schedule(() => Promise.resolve());

    expect(clock.now()).toBe(200);
  });
});
