import { performance } from 'node:perf_hooks';

export interface Clock {
  now(): number;
  sleep(milliseconds: number): Promise<void>;
}

// An interface can't be an injection token, so the clock gets this one.
export const CLOCK = Symbol('CLOCK');

export const systemClock: Clock = {
  now: () => performance.now(),
  sleep: (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
};

// Starts requests at least 1000/N ms apart, so no one-second window holds more
// than N starts. SEC allows 10 per second per IP address and sends no
// rate-limit headers, so the client has to pace itself (K41).
export class RateLimiter {
  private readonly interval: number;
  private nextStart = Number.NEGATIVE_INFINITY;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    maxPerSecond: number,
    private readonly clock: Clock = systemClock,
  ) {
    this.interval = 1000 / maxPerSecond;
  }

  schedule<T>(task: () => Promise<T>): Promise<T> {
    // Each turn waits for the one before it, so requests start in arrival order.
    const turn = this.queue.then(() => this.waitForSlot());
    this.queue = turn;
    return turn.then(task);
  }

  private async waitForSlot(): Promise<void> {
    const now = this.clock.now();
    const start = Math.max(now, this.nextStart);
    if (start > now) {
      await this.clock.sleep(start - now);
    }
    this.nextStart = start + this.interval;
  }
}
