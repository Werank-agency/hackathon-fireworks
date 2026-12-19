import "server-only";

import { gatewayGet } from "@/lib/gateway/client";
import { budgetQueryValue } from "@/lib/gateway/party";
import { currencyFromFormatted } from "@/lib/gateway/places";
import { convertToUsd, formatOriginalAmount } from "@/lib/inventory/currency";
import type { JourneyOption } from "@/lib/journey-types";

export type ActivitySearchParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  maxBudgetUsd?: number;
  limit?: number;
  /** Keep eSIM / Wi-Fi listings when the traveller asked for connectivity. */
  allowConnectivity?: boolean;
};

export type ActivitySearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

type ActivityItem = {
  id?: number | string;
  title?: string;
  subtitle?: string;
  image?: string;
  price?: number;
  priceDisplay?: string;
  comparePrice?: number;
  promoTags?: string[];
  tags?: string[];
  campaignTags?: string[];
  rating?: number;
  reviewCount?: number;
  bookedText?: string;
  reviewText?: string;
  soldOut?: boolean;
  deepLink?: string;
};

type ActivitySearchData = {
  count?: number;
  total?: number;
  items?: ActivityItem[];
  query?: string;
  searchCity?: string;
};

type ActivityDetail = {
  id?: string | number;
  title?: string;
  description?: string;
  highlights?: string[];
  inclusions?: string[];
  exclusions?: string[];
  images?: string[];
  cancellation?: string;
  duration?: string;
  [key: string]: unknown;
};

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}

const CONNECTIVITY = /e-?sim|\bsim\b|wi-?fi|data plan|mobile data/i;

function isConnectivity(item: ActivityItem): boolean {
  return CONNECTIVITY.test(`${item.title ?? ""} ${item.subtitle ?? ""}`);
}

function pickItems(
  items: ActivityItem[],
  limit: number,
  maxUsd?: number,
  allowConnectivity?: boolean,
): ActivityItem[] {
  const available = items.filter((item) => !item.soldOut);
  const relevant = allowConnectivity ? available : available.filter((item) => !isConnectivity(item));
  const pool = relevant.length ? relevant : available;
  const priced = pool.map((item) => {
    const currency = currencyFromFormatted(item.priceDisplay);
    return { item, price: convertToUsd(Math.max(0, num(item.price)), currency).price };
  });
  const affordable = maxUsd && maxUsd > 0 ? priced.filter((p) => p.price <= maxUsd) : priced;
  const chosen = (affordable.length ? affordable : priced).slice(0, Math.max(1, limit));
  return chosen.map((p) => p.item);
}

export async function searchActivities(params: ActivitySearchParams): Promise<ActivitySearchResult> {
  const q = params.city.trim();
  if (!q) {
    return { ok: false, reason: "no_results", message: "City is required for activity search." };
  }

  const limit = Math.max(1, Math.min(params.limit ?? 24, 30));
  const size = Math.max(limit, 24);
  const budget = budgetQueryValue(params.maxBudgetUsd);
  const cacheKey = `gw:act:v3:${q.toLowerCase()}:${size}:${budget ?? "all"}:relevant`;

  const runSearch = (budgetCap?: number) =>
    gatewayGet<ActivitySearchData>("/klook/search", {
      query: {
        q,
        start: 1,
        size,
        sort: "most_relevant",
        budget: budgetCap,
      },
      cacheKey: budgetCap ? cacheKey : `gw:act:v3:${q.toLowerCase()}:${size}:all:relevant`,
    });

  let result = await runSearch(budget);
  if (result.ok && !(result.data?.items?.length) && budget) {
    result = await runSearch(undefined);
  }

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const items = result.data?.items ?? [];
  if (!items.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No activities found for ${params.city}.`,
    };
  }

  const picked = pickItems(items, limit, params.maxBudgetUsd, params.allowConnectivity);
  const adults = Math.max(1, params.adults);

  // Optionally enrich the first few with activity detail (images / highlights).
  const detailMap = new Map<string, ActivityDetail>();
  await Promise.all(
    picked.slice(0, Math.min(3, picked.length)).map(async (item) => {
      const id = String(item.id ?? "");
      if (!id) return;
      const detail = await gatewayGet<ActivityDetail>("/klook/activity", {
        query: { id },
        cacheKey: `gw:act:activity:${id}`,
      });
      if (detail.ok) detailMap.set(id, detail.data);
    }),
  );

  const options: JourneyOption[] = picked.map((item, index) => {
    const id = String(item.id ?? index);
    const currency = currencyFromFormatted(item.priceDisplay);
    const partySize = adults + Math.max(0, params.children);
    const perPerson = num(item.price);
    const total = perPerson * Math.max(1, partySize);
    const converted = convertToUsd(total, currency);
    const detail = detailMap.get(id);
    const tags = [...new Set([...(item.tags ?? []), ...(item.promoTags ?? [])].filter(Boolean))];
    const freeCancel = tags.some((t) => /free cancellation/i.test(t));
    const images = [
      item.image,
      ...((detail?.images as string[] | undefined) ?? []),
    ].filter((url): url is string => Boolean(url));

    const highlights =
      (Array.isArray(detail?.highlights) ? detail.highlights.map(String) : undefined) ||
      tags.slice(0, 5);

    return {
      id: `fw-exp-${id}`,
      name: item.title || "Experience",
      detail: item.subtitle || params.city,
      price: converted.price,
      features: tags.slice(0, 4),
      provider: "live",
      source: "live" as const,
      rateKey: id,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [
        item.rating != null ? `${item.rating}/5` : "",
        item.reviewText || (item.reviewCount != null ? `${item.reviewCount} reviews` : ""),
        item.bookedText || "",
        `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ].filter(Boolean),
      image: images[0],
      images: images.length ? images : undefined,
      description:
        (typeof detail?.description === "string" && detail.description) ||
        item.subtitle ||
        undefined,
      highlights,
      included: Array.isArray(detail?.inclusions)
        ? detail.inclusions.map(String)
        : undefined,
      excluded: Array.isArray(detail?.exclusions)
        ? detail.exclusions.map(String)
        : undefined,
      cancellation: freeCancel
        ? "Free cancellation"
        : typeof detail?.cancellation === "string"
          ? detail.cancellation
          : undefined,
      facts: [
        item.subtitle ? { label: "Category", value: item.subtitle } : null,
        item.rating != null
          ? {
              label: "Rating",
              value: `${item.rating}/5${item.reviewCount != null ? ` · ${item.reviewCount} reviews` : ""}`,
            }
          : null,
        {
          label: "Price",
          value: `${formatOriginalAmount(perPerson, currency)} per person · ${adults} adult${adults === 1 ? "" : "s"}`,
        },
        typeof detail?.duration === "string" ? { label: "Duration", value: detail.duration } : null,
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    };
  });

  if (options[0]) options[0].tag = "Top pick";
  if (options[1]) options[1].tag = "Popular";

  return { ok: true, options, cached: result.cached };
}
