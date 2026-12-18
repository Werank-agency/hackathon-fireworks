import "server-only";

import { createHash } from "node:crypto";
import { cacheGet, cacheSet, cacheSingleflight, DEFAULT_TTL_MS } from "@/lib/hotelbeds/cache";
import {
  acquireRequestSlot,
  bucketOf,
  markQuotaExhausted,
  syncBucketFromHeaders,
} from "@/lib/hotelbeds/rate-limit";

export type HotelbedsFailureReason =
  | "unauthorized"
  | "quota"
  | "rate_limited"
  | "no_results"
  | "network"
  | "forbidden";

export type HotelbedsResult<T> =
  | { ok: true; data: T; cached: boolean }
  | { ok: false; reason: HotelbedsFailureReason; message: string };

type FetchOptions = {
  method?: "GET" | "POST";
  body?: unknown;
  /** Cache key suffix; when provided the response is cached and deduped. */
  cacheKey?: string;
  ttlMs?: number;
  timeoutMs?: number;
  /** Extra headers (e.g. X-User for Car Hire). */
  headers?: Record<string, string>;
};

const TEST_BASE = "https://api.test.hotelbeds.com";
const LIVE_BASE = "https://api.hotelbeds.com";

/**
 * Suites that returned "Access to this API has been disallowed" (403) on this key.
 * Remembering them avoids re-calling disabled suites on every plan and wasting
 * the evaluation quota.
 */
const DISABLED_KEY = "__doableHotelbedsDisabledSuites";

type DisabledReason = "forbidden" | "unauthorized";

function suiteOf(path: string): string {
  return path.replace(/^\/+/, "").split("/")[0] ?? "";
}

function disabledSuites(): Map<string, DisabledReason> {
  const g = globalThis as typeof globalThis & { [DISABLED_KEY]?: Map<string, DisabledReason> };
  if (!g[DISABLED_KEY]) g[DISABLED_KEY] = new Map();
  return g[DISABLED_KEY];
}

export function isSuiteDisabled(path: string): boolean {
  return disabledSuites().has(suiteOf(path));
}

export function suiteDisabledReason(path: string): DisabledReason | undefined {
  return disabledSuites().get(suiteOf(path));
}

function markSuiteDisabled(path: string, reason: DisabledReason = "forbidden") {
  disabledSuites().set(suiteOf(path), reason);
}

/** Test-only helper to clear remembered disabled suites. */
export function resetDisabledSuites() {
  disabledSuites().clear();
}

export type HotelbedsSuite = "hotels" | "activities" | "transfers" | "carhire" | "bundle";

/** Maps a request path to its Hotelbeds suite (each suite has its own API key). */
export function suiteForPath(path: string): HotelbedsSuite {
  const clean = path.replace(/^\/+/, "");
  if (clean.startsWith("activity-api") || clean.startsWith("activity-content-api")) return "activities";
  if (clean.startsWith("transfer-api")) return "transfers";
  if (clean.startsWith("carhire-")) return "carhire";
  if (clean.startsWith("bundle-") || clean.startsWith("multiservice-")) return "bundle";
  return "hotels";
}

type SuiteCredentials = { apiKey: string; secret: string };

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

/**
 * Resolves the API key + secret for a suite. Each suite key has its own secret
 * on the Hotelbeds dashboard; a suite falls back to the shared HOTELBEDS_SECRET
 * when no suite-specific secret is configured.
 */
export function credentialsForSuite(suite: HotelbedsSuite): SuiteCredentials {
  const sharedKey = env("HOTELBEDS_API_KEY");
  const sharedSecret = env("HOTELBEDS_SECRET");
  switch (suite) {
    case "activities":
      return {
        apiKey: env("HOTELBEDS_ACTIVITIES_KEY") || sharedKey,
        secret: env("HOTELBEDS_ACTIVITIES_SECRET") || sharedSecret,
      };
    case "transfers":
      return {
        apiKey: env("HOTELBEDS_TRANSFERS_KEY") || sharedKey,
        secret: env("HOTELBEDS_TRANSFERS_SECRET") || sharedSecret,
      };
    case "bundle":
      return {
        apiKey: env("HOTELBEDS_BUNDLE_KEY") || sharedKey,
        secret: env("HOTELBEDS_BUNDLE_SECRET") || sharedSecret,
      };
    case "carhire":
      return {
        apiKey: env("HOTELBEDS_CARHIRE_KEY") || sharedKey,
        secret: env("HOTELBEDS_CARHIRE_SECRET") || sharedSecret,
      };
    default:
      return { apiKey: sharedKey, secret: sharedSecret };
  }
}

export function hotelbedsConfigured(): boolean {
  return Boolean(env("HOTELBEDS_API_KEY") && env("HOTELBEDS_SECRET"));
}

export function suiteConfigured(suite: HotelbedsSuite): boolean {
  const creds = credentialsForSuite(suite);
  return Boolean(creds.apiKey && creds.secret);
}

function baseUrl(): string {
  return process.env.HOTELBEDS_ENV?.trim().toLowerCase() === "live" ? LIVE_BASE : TEST_BASE;
}

/** X-Signature = SHA-256 hex of apiKey + secret + unix timestamp in seconds. */
export function signHotelbedsRequest(apiKey: string, secret: string, timestampSeconds: number): string {
  return createHash("sha256").update(`${apiKey}${secret}${timestampSeconds}`).digest("hex");
}

function authHeaders(suite: HotelbedsSuite, extra?: Record<string, string>): Record<string, string> {
  const { apiKey, secret } = credentialsForSuite(suite);
  const timestamp = Math.floor(Date.now() / 1000);
  return {
    Accept: "application/json",
    "Accept-Encoding": "gzip",
    "Api-key": apiKey,
    "X-Signature": signHotelbedsRequest(apiKey, secret, timestamp),
    ...(extra ?? {}),
  };
}

function extractErrorMessage(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const data = payload as {
    error?: string | { message?: string; description?: string };
    message?: string;
    errors?: Array<{ text?: string; description?: string }>;
  };
  if (typeof data.error === "string") return data.error;
  if (data.error) return data.error.message ?? data.error.description ?? "";
  if (typeof data.message === "string") return data.message;
  if (Array.isArray(data.errors) && data.errors.length) {
    return data.errors.map((e) => e.text ?? e.description ?? "").filter(Boolean).join("; ");
  }
  return "";
}

function looksLikeQuotaError(status: number, message: string): boolean {
  const lower = message.toLowerCase();
  if (/\bquota\b|too many requests|rate limit|limit exceeded|exceeded/.test(lower)) return true;
  // Evaluation keys return 403 with a quota wording when the 50/day quota is spent.
  // A plain "Access to this API has been disallowed" 403 means the suite is not
  // enabled on this key — that must NOT burn the daily quota counter.
  if (status !== 403) return false;
  return /quota|exceeded|too many|rate limit|limit reached/.test(lower);
}

async function performRequest<T>(
  path: string,
  options: FetchOptions,
): Promise<HotelbedsResult<T>> {
  const method = options.method ?? "GET";
  const url = `${baseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const timeoutMs = options.timeoutMs ?? 15000;

  const attempt = async (): Promise<
    | { kind: "ok"; data: T }
    | { kind: "fail"; reason: HotelbedsFailureReason; message: string; retryable?: boolean }
  > => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        ...authHeaders(suiteForPath(path), options.headers),
      };
      let body: string | undefined;
      if (method === "POST") {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.body ?? {});
      }
      const response = await fetch(url, {
        method,
        headers,
        body,
        signal: controller.signal,
        cache: "no-store",
      });

      const text = await response.text();
      let payload: unknown = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = null;
      }

      // Keep this API bucket's daily counter in sync with Hotelbeds' own
      // rate-limit headers (each suite has its own limit and reset time).
      syncBucketFromHeaders(bucketOf(path), response.headers);

      if (response.ok) {
        return { kind: "ok", data: payload as T };
      }

      const apiMessage = extractErrorMessage(payload) || response.statusText || "Hotelbeds request failed";
      if (response.status === 401) {
        // A key with a mismatched secret is rejected with 401 on every call;
        // remember it so we do not keep spending quota on a suite we cannot use.
        markSuiteDisabled(path, "unauthorized");
        return {
          kind: "fail",
          reason: "unauthorized",
          message: "Hotelbeds rejected the API credentials for this suite.",
        };
      }
      if (looksLikeQuotaError(response.status, apiMessage)) {
        const resetSec = Number.parseInt(response.headers.get("x-ratelimit-reset") ?? "", 10);
        markQuotaExhausted(
          bucketOf(path),
          Number.isFinite(resetSec) && resetSec > 0 ? resetSec * 1000 : null,
        );
        return {
          kind: "fail",
          reason: "quota",
          message: "Hotelbeds quota reached. Showing illustrative options until it resets.",
        };
      }
      if (response.status === 403) {
        // The key is valid but this suite is not enabled on it.
        markSuiteDisabled(path);
        return {
          kind: "fail",
          reason: "forbidden",
          message: "This Hotelbeds suite is not enabled on the current API key.",
        };
      }
      if (response.status === 404 && path.startsWith("/carhire")) {
        // Car Hire content/booking services are not exposed on this key.
        markSuiteDisabled("/carhire-booking-api/");
        markSuiteDisabled("/carhire-distribution-service/");
        return {
          kind: "fail",
          reason: "forbidden",
          message: "Car hire is not enabled on this Hotelbeds key.",
        };
      }
      if (response.status === 429) {
        return {
          kind: "fail",
          reason: "rate_limited",
          message: "Hotelbeds rate limit reached. Showing illustrative options.",
        };
      }
      if (response.status >= 500) {
        return { kind: "fail", reason: "network", message: "Hotelbeds is temporarily unavailable.", retryable: true };
      }
      // 400s are usually validation errors (e.g. no availability for the dates).
      return { kind: "fail", reason: "no_results", message: apiMessage };
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      return {
        kind: "fail",
        reason: "network",
        message: aborted ? "Hotelbeds request timed out." : "Could not reach Hotelbeds.",
        retryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  // Retry once on transient failures (5xx / timeout).
  let result = await attempt();
  if (result.kind === "fail" && result.retryable) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    result = await attempt();
  }

  if (result.kind === "ok") return { ok: true, data: result.data, cached: false };
  return { ok: false, reason: result.reason, message: result.message };
}

/**
 * Authenticated Hotelbeds request with evaluation safeguards:
 *  - signature auth
 *  - sliding-window rate limit (8 req / 4s) + daily quota guard (50/day)
 *  - in-process TTL cache + singleflight dedupe
 *  - one retry on transient 5xx/timeout
 */
export async function hotelbedsFetch<T>(
  path: string,
  options: FetchOptions = {},
): Promise<HotelbedsResult<T>> {
  const suite = suiteForPath(path);
  if (!suiteConfigured(suite)) {
    return {
      ok: false,
      reason: "unauthorized",
      message: `Hotelbeds ${suite} credentials are not configured.`,
    };
  }

  const disabled = suiteDisabledReason(path);
  if (disabled) {
    return {
      ok: false,
      reason: disabled,
      message:
        disabled === "unauthorized"
          ? "Hotelbeds rejected the API credentials for this suite."
          : "This Hotelbeds suite is not enabled on the current API key.",
    };
  }

  const method = options.method ?? "GET";
  const cacheKey =
    options.cacheKey ?? `${method}:${path}:${options.body ? JSON.stringify(options.body) : ""}`;

  const hit = cacheGet<T>(cacheKey);
  if (hit) return { ok: true, data: hit.value, cached: true };

  return cacheSingleflight(cacheKey, async () => {
    // Re-check the cache inside singleflight in case another call just filled it.
    const again = cacheGet<T>(cacheKey);
    if (again) return { ok: true as const, data: again.value, cached: true };

    const slot = await acquireRequestSlot(bucketOf(path));
    if (!slot.ok) {
      return { ok: false as const, reason: slot.reason, message: slot.message };
    }

    const result = await performRequest<T>(path, options);
    if (result.ok) {
      cacheSet(cacheKey, result.data, options.ttlMs ?? DEFAULT_TTL_MS);
    }
    return result;
  });
}
