/**
 * Server-side rate control for the reader proxy.
 *
 * Rules from PROMPT.md §3:
 *   - token bucket capped at 15 requests / minute
 *   - one request at a time (serialised through a promise chain)
 *   - a staggered delay (default 4000ms) between consecutive requests
 *
 * The bucket lives in module scope, so it is per serverless instance. That is
 * intentionally conservative: a cold instance simply starts full.
 */

const MAX_REQUESTS_PER_MINUTE = 15;
const WINDOW_MS = 60_000;

let tokens = MAX_REQUESTS_PER_MINUTE;
let windowStart = Date.now();
let lastRequestAt = 0;

/** Serialises all proxy calls — never more than one in flight. */
let chain: Promise<unknown> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function refillLocked(): void {
  const now = Date.now();
  const elapsed = now - windowStart;
  if (elapsed >= WINDOW_MS) {
    // Whole window(s) elapsed — reset, carrying over unused capacity from the
    // most recent partial window.
    const windows = Math.floor(elapsed / WINDOW_MS);
    tokens = Math.min(
      MAX_REQUESTS_PER_MINUTE,
      tokens + windows * MAX_REQUESTS_PER_MINUTE
    );
    windowStart += windows * WINDOW_MS;
  }
}

async function takeToken(): Promise<void> {
  // Wait until the bucket has capacity.
  for (;;) {
    refillLocked();
    if (tokens > 0) {
      tokens -= 1;
      return;
    }
    const waitMs = WINDOW_MS - (Date.now() - windowStart) + 50;
    await sleep(Math.max(waitMs, 50));
  }
}

/**
 * Run `fn` under the rate limiter. `staggerMs` is the minimum delay enforced
 * between the end of one proxy call and the start of the next.
 */
export function withRateLimit<T>(staggerMs: number, fn: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    await takeToken();

    const sinceLast = Date.now() - lastRequestAt;
    if (lastRequestAt > 0 && sinceLast < staggerMs) {
      await sleep(staggerMs - sinceLast);
    }

    try {
      lastRequestAt = Date.now();
      return await fn();
    } finally {
      lastRequestAt = Date.now();
    }
  };

  // Chain so calls are strictly serialised, and never let a rejection poison
  // the chain for subsequent callers.
  const next = chain.then(run, run);
  chain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/** Current bucket state — surfaced in Settings so the user can see throttling. */
export function rateLimitState(): {
  available: number;
  maxPerMinute: number;
  secondsUntilRefill: number;
} {
  refillLocked();
  return {
    available: tokens,
    maxPerMinute: MAX_REQUESTS_PER_MINUTE,
    secondsUntilRefill: Math.max(
      0,
      Math.ceil((WINDOW_MS - (Date.now() - windowStart)) / 1000)
    ),
  };
}
