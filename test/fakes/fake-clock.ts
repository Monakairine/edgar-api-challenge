import type { Clock } from '../../src/sec/rate-limiter';

// Time moves only when code sleeps, so tests check timing without waiting.
export class FakeClock implements Clock {
  private time = 0;
  readonly sleeps: number[] = [];

  now(): number {
    return this.time;
  }

  sleep(milliseconds: number): Promise<void> {
    this.sleeps.push(milliseconds);
    this.time += milliseconds;
    return Promise.resolve();
  }
}
