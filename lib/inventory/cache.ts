import "server-only";

type CacheEntry = { expiresAt: number; value: unknown };

type CacheState = {
  entries: Map<string, CacheEntry>;
  inflight: Map<string, Promise<unknown>>;
};

const STATE_KEY = "__doablelyInventoryCache";
export const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function state(): CacheState {
  const g = globalThis as typeof globalThis & { [STATE_KEY]?: CacheState };
  if (!g[STATE_KEY]) {
    g[STATE_KEY] = { entries: new Map(), inflight: new Map() };
  }
  return g[STATE_KEY];
}

export function cacheGet<T>(key: string): { value: T; cached: true } | null {
  const s = state();
  const entry = s.entries.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    s.entries.delete(key);
    return null;
  }
  return { value: entry.value as T, cached: true };
}

export function cacheSet(key: string, value: unknown, ttlMs = DEFAULT_TTL_MS) {
  const s = state();
  s.entries.set(key, { expiresAt: Date.now() + ttlMs, value });
  // Keep the in-process cache bounded.
  if (s.entries.size > 200) {
    const now = Date.now();
    for (const [k, v] of s.entries) {
      if (v.expiresAt <= now) s.entries.delete(k);
    }
    while (s.entries.size > 200) {
      const oldest = s.entries.keys().next().value;
      if (oldest === undefined) break;
      s.entries.delete(oldest);
    }
  }
}

/** Deduplicates concurrent identical requests (singleflight). */
export async function cacheSingleflight<T>(
  key: string,
  loader: () => Promise<T>,
): Promise<T> {
  const s = state();
  const existing = s.inflight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = loader().finally(() => {
    s.inflight.delete(key);
  });
  s.inflight.set(key, promise);
  return promise;
}

export function cacheClear() {
  const s = state();
  s.entries.clear();
  s.inflight.clear();
}
