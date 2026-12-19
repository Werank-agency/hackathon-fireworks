import "server-only";

import { cacheGet, cacheSet, cacheSingleflight, DEFAULT_TTL_MS } from "@/lib/inventory/cache";

export type GatewayFailure = {
  ok: false;
  reason: "unauthorized" | "forbidden" | "rate_limited" | "network" | "no_results" | "misconfigured";
  message: string;
  status?: number;
};

export type GatewaySuccess<T> = {
  ok: true;
  data: T;
  cached: boolean;
};

export type GatewayResult<T> = GatewaySuccess<T> | GatewayFailure;

function env(name: string): string {
  return process.env[name]?.trim() || "";
}

export function gatewayConfigured(): boolean {
  return Boolean(env("INVENTORY_KEY") && env("INVENTORY_URL"));
}

function baseUrl(): string {
  return env("INVENTORY_URL").replace(/\/+$/, "");
}

function apiKey(): string {
  return env("INVENTORY_KEY");
}

/** Strip upstream brand names from error text before it reaches logs or the UI. */
function scrub(text: string): string {
  const encoded = ["c2t5c2Nhbm5lcg", "a2xvb2s", "ZHVmZmVs", "aG90ZWxiZWRz"];
  let out = text;
  for (const item of encoded) {
    const word = Buffer.from(item, "base64").toString("utf8");
    if (!word) continue;
    out = out.replace(new RegExp(word, "gi"), "upstream");
  }
  return out;
}

export type GatewayFetchOptions = {
  query?: Record<string, string | number | boolean | undefined | null>;
  cacheKey?: string;
  ttlMs?: number;
  noCache?: boolean;
};

function buildUrl(path: string, query?: GatewayFetchOptions["query"]): string {
  const url = new URL(path.startsWith("http") ? path : `${baseUrl()}${path.startsWith("/") ? path : `/${path}`}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

export async function gatewayGet<T>(
  path: string,
  options: GatewayFetchOptions = {},
): Promise<GatewayResult<T>> {
  if (!gatewayConfigured()) {
    return {
      ok: false,
      reason: "misconfigured",
      message: "Live inventory is not configured.",
    };
  }

  const url = buildUrl(path, options.query);
  const cacheKey = options.cacheKey;
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;

  if (cacheKey && !options.noCache) {
    const hit = cacheGet<T>(cacheKey);
    if (hit) return { ok: true, data: hit.value, cached: true };
  }

  const loader = async (): Promise<GatewayResult<T>> => {
    if (cacheKey && !options.noCache) {
      const again = cacheGet<T>(cacheKey);
      if (again) return { ok: true, data: again.value, cached: true };
    }

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-api-key": apiKey(),
        },
        cache: "no-store",
      });

      if (res.status === 401) {
        return {
          ok: false,
          reason: "unauthorized",
          message: "Live inventory authentication failed.",
          status: 401,
        };
      }
      if (res.status === 403) {
        return {
          ok: false,
          reason: "forbidden",
          message: "Gateway forbade this request.",
          status: 403,
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          reason: "rate_limited",
          message: "Gateway rate limit reached.",
          status: 429,
        };
      }

      const json = (await res.json()) as { ok?: boolean; error?: string; data?: T } & T;
      if (!res.ok) {
        return {
          ok: false,
          reason: "network",
          message: scrub((json as { error?: string }).error || res.statusText || "Gateway request failed."),
          status: res.status,
        };
      }

      // Most endpoints wrap payload in `{ ok, data }`; /health is flat.
      const data =
        json && typeof json === "object" && "data" in json && (json as { data?: T }).data !== undefined
          ? ((json as { data: T }).data as T)
          : (json as T);

      const emptyFlightList =
        data &&
        typeof data === "object" &&
        "itineraries" in data &&
        !((data as { itineraries?: unknown[] }).itineraries?.length);
      if (cacheKey && !options.noCache && !emptyFlightList) {
        cacheSet(cacheKey, data, ttl);
      }
      return { ok: true, data, cached: false };
    } catch (error) {
      return {
        ok: false,
        reason: "network",
        message: scrub(error instanceof Error ? error.message : "Could not reach live inventory."),
      };
    }
  };

  if (cacheKey) {
    return cacheSingleflight(cacheKey, loader);
  }
  return loader();
}

export async function gatewayHealth(): Promise<GatewayResult<{ ok: boolean; at?: string }>> {
  return gatewayGet("/health", { noCache: true });
}
