// Sliding-window rate limiter kept in memory.
// Example: new SlidingWindowRateLimiter(5, 10_000) = max 5 hits per 10 seconds per key.
// The check-and-record happens synchronously (no await), so even many
// requests arriving at the same moment are counted correctly.
export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  // Records a hit for `key` if allowed. Returns whether it was allowed.
  tryHit(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    const windowStart = now - this.windowMs;
    const recent = (this.hits.get(key) || []).filter((time) => time > windowStart);

    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      const retryAfterMs = recent[0] + this.windowMs - now;
      return { allowed: false, retryAfterMs };
    }

    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }

  reset() {
    this.hits.clear();
  }
}
