import "server-only";

/**
 * Hotelbeds APItude quotas are tracked per API bucket (one per API suite /
 * key). Evaluation keys have very different daily limits per suite:
 *  - Hotels availability (`hotel-api`):        50 req/day
 *  - Hotel content (`hotel-content-api`):      50 req/day (its own quota bucket)
 *  - Activities (`activity-api`):              5,000 req/day
 *  - Transfers (`transfer-api`):               50,000 req/day
 *  - Car hire:                                 50 req/day
 *
 * One exhausted suite must never block another, so each bucket keeps its own
 * daily counter. Limits and reset timestamps are synced from the API's own
 * `x-ratelimit-limit` / `x-ratelimit-remaining` / `x-ratelimit-reset` headers
 * when present. Counters live on globalThis so they survive Next.js hot
 * reloads and are shared between route handlers in the same server process.
 */

type BucketState = {
  timestamps: number[];
  day: string;
  dayCount: number;
  limit: number;
  /** Epoch ms when the API says the daily quota resets (null = UTC midnight). */
  resetAt: number | null;
  /** Epoch ms after which an exhausted bucket may send one probe request. */
  probeAfter: number | null;
  queue: Promise<void>;
};

/**
 * How long an exhausted bucket waits before sending a single probe request to
 * re-check the API's own rate-limit headers. Hotelbeds resets quotas on its
 * own schedule; without a probe a locally-exhausted bucket would never notice
 * that the API is serving requests again.
 */
const QUOTA_PROBE_INTERVAL_MS = 3 * 60 * 1000;

type LimiterState = {
  buckets: Map<string, BucketState>;
};

const STATE_KEY = "__doableHotelbedsLimiter";

const DEFAULT_DAILY_LIMITS: Record<string, number> = {
  "hotel-api": 50,
  "hotel-content-api": 50,
  "activity-api": 5000,
  "transfer-api": 50000,
  "carhire-booking-api": 50,
  "carhire-distribution-service": 50,
  "bundle-api": 50,
};

function envInt(name: string, fallback: number): number {
  const raw = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/** Normalises a request path (or bucket name) to its API bucket. */
export function bucketOf(pathOrBucket: string): string {
  return pathOrBucket.replace(/^\/+/, "").split("/")[0] || "hotel-api";
}

function dailyLimitFor(bucket: string): number {
  const envName =
    bucket === "hotel-api"
      ? "HOTELBEDS_DAILY_LIMIT"
      : bucket === "hotel-content-api"
        ? "HOTELBEDS_CONTENT_DAILY_LIMIT"
        : bucket === "activity-api"
          ? "HOTELBEDS_ACTIVITIES_DAILY_LIMIT"
          : bucket === "transfer-api"
            ? "HOTELBEDS_TRANSFERS_DAILY_LIMIT"
            : undefined;
  const raw = envName ? Number.parseInt(process.env[envName] ?? "", 10) : NaN;
  if (Number.isFinite(raw) && raw > 0) return raw;
  return DEFAULT_DAILY_LIMITS[bucket] ?? envInt("HOTELBEDS_DAILY_LIMIT", 50);
}

export function rateLimitConfig(bucket = "hotel-api") {
  return {
    limit: envInt("HOTELBEDS_RATE_LIMIT", 8),
    windowMs: envInt("HOTELBEDS_RATE_WINDOW_MS", 4000),
    dailyLimit: dailyLimitFor(bucket),
  };
}

function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function state(): LimiterState {
  const g = globalThis as typeof globalThis & { [STATE_KEY]?: LimiterState };
  // Guard against a stale shape from a previous hot-reload (pre-bucket state).
  if (!g[STATE_KEY] || !g[STATE_KEY].buckets) {
    g[STATE_KEY] = { buckets: new Map() };
  }
  return g[STATE_KEY];
}

function bucketState(bucket: string): BucketState {
  const s = state();
  let b = s.buckets.get(bucket);
  if (!b) {
    b = {
      timestamps: [],
      day: utcDay(),
      dayCount: 0,
      limit: dailyLimitFor(bucket),
      resetAt: null,
      probeAfter: null,
      queue: Promise.resolve(),
    };
    s.buckets.set(bucket, b);
  }
  const now = Date.now();
  if (b.resetAt !== null && now >= b.resetAt) {
    // The API's own reset timestamp passed — start a fresh day.
    b.dayCount = 0;
    b.resetAt = null;
    b.probeAfter = null;
    b.day = utcDay(now);
  } else if (b.resetAt === null && b.day !== utcDay(now)) {
    b.day = utcDay(now);
    b.dayCount = 0;
    b.probeAfter = null;
  }
  return b;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getQuotaState(bucket = "hotel-api") {
  const b = bucketState(bucket);
  const { limit, windowMs } = rateLimitConfig(bucket);
  const now = Date.now();
  const recent = b.timestamps.filter((t) => now - t < windowMs);
  return {
    bucket,
    day: b.day,
    used: b.dayCount,
    remaining: Math.max(0, b.limit - b.dayCount),
    dailyLimit: b.limit,
    resetAt: b.resetAt,
    windowUsed: recent.length,
    windowLimit: limit,
    windowMs,
  };
}

export type AcquireResult =
  | { ok: true }
  | { ok: false; reason: "quota" | "rate_limited"; message: string };

/**
 * Reserves one request slot for a bucket. Calls are serialized per bucket so a
 * burst of parallel suite calls waits for the sliding window instead of
 * tripping Hotelbeds' limiter.
 */
export function acquireRequestSlot(bucket = "hotel-api"): Promise<AcquireResult> {
  const b = bucketState(bucket);
  const { limit, windowMs } = rateLimitConfig(bucket);

  const run = async (): Promise<AcquireResult> => {
    // Daily quota check first — never hit the API once this bucket is spent,
    // except for one periodic probe so a reset on Hotelbeds' side is noticed.
    if (b.dayCount >= b.limit) {
      const now = Date.now();
      const probeDue = b.probeAfter == null || now >= b.probeAfter;
      if (!probeDue) {
        return {
          ok: false,
          reason: "quota",
          message: `Hotelbeds quota reached for ${bucket} (${b.limit} requests). Showing illustrative options until it resets.`,
        };
      }
      // Allow one probe request; response headers will re-sync the counter.
      b.probeAfter = now + QUOTA_PROBE_INTERVAL_MS;
      b.dayCount = b.limit - 1;
    }

    // Sliding window: wait until fewer than `limit` requests happened in `windowMs`.
    // Hard cap the wait so a misconfigured limit can never hang a request.
    const maxWaitMs = windowMs * 3;
    let waited = 0;
    for (;;) {
      const now = Date.now();
      b.timestamps = b.timestamps.filter((t) => now - t < windowMs);
      if (b.timestamps.length < limit) break;
      const oldest = b.timestamps[0] ?? now;
      const waitFor = Math.max(50, windowMs - (now - oldest) + 25);
      if (waited + waitFor > maxWaitMs) {
        return {
          ok: false,
          reason: "rate_limited",
          message: "Hotelbeds rate limit is busy right now. Showing illustrative options.",
        };
      }
      waited += waitFor;
      await sleep(waitFor);
    }

    const now = Date.now();
    b.timestamps.push(now);
    b.dayCount += 1;
    return { ok: true };
  };

  const next = b.queue.then(run, run);
  b.queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** Marks ONLY this bucket as quota-exhausted (other suites stay usable). */
export function markQuotaExhausted(bucket: string, resetAt?: number | null) {
  const b = bucketState(bucket);
  const now = Date.now();
  b.dayCount = Math.max(b.dayCount, b.limit);
  if (resetAt && resetAt > now) b.resetAt = resetAt;
  // Probe again after the interval (or sooner if the API says it resets first).
  const nextProbe = now + QUOTA_PROBE_INTERVAL_MS;
  b.probeAfter =
    b.resetAt && b.resetAt > now ? Math.min(b.resetAt, nextProbe) : nextProbe;
}

/**
 * Syncs a bucket's local counter with Hotelbeds' rate-limit response headers
 * (`x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset`). Ignores
 * placeholder headers (remaining 0 with reset 0) some suites send.
 */
export function syncBucketFromHeaders(bucket: string, headers: Headers) {
  const b = bucketState(bucket);
  const limit = Number.parseInt(headers.get("x-ratelimit-limit") ?? "", 10);
  const remaining = Number.parseInt(headers.get("x-ratelimit-remaining") ?? "", 10);
  const resetSec = Number.parseInt(headers.get("x-ratelimit-reset") ?? "", 10);

  if (Number.isFinite(limit) && limit > 0) b.limit = limit;
  const resetMs = Number.isFinite(resetSec) && resetSec > 0 ? resetSec * 1000 : null;
  if (resetMs && resetMs > Date.now()) b.resetAt = resetMs;

  if (Number.isFinite(remaining) && remaining >= 0 && (resetMs !== null || remaining > 0)) {
    // The API's headers are authoritative: if it reports remaining requests,
    // trust it even when our local guard previously thought the bucket was
    // exhausted (e.g. the API reset its counter earlier than expected).
    const used = Math.max(0, b.limit - remaining);
    b.dayCount = remaining === 0 && resetMs !== null ? Math.max(b.dayCount, b.limit) : used;
    if (remaining > 0) b.probeAfter = null;
  }
}

/** Test-only helper: resets every bucket's limiter counters. */
export function resetRateLimiter() {
  state().buckets.clear();
}
