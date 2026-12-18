import "server-only";

import { hotelbedsFetch } from "@/lib/hotelbeds/client";
import { convertToUsd, formatOriginalAmount, usdToLocal } from "@/lib/hotelbeds/currency";
import { resolveDestinationCodes } from "@/lib/hotelbeds/codes";
import { stripHtml } from "@/lib/hotelbeds/text";
import type { JourneyOption } from "@/lib/journey-types";

type ActivityAmount = { paxType?: string; amount?: string | number };

type ActivityRateDetail = {
  rateKey?: string;
  totalAmount?: { amount?: string | number };
  paxAmounts?: ActivityAmount[];
  operationDates?: Array<{ from?: string; to?: string }>;
};

type ActivityRate = {
  rateCode?: string;
  rateClass?: string;
  freeCancellation?: boolean;
  rateDetails?: ActivityRateDetail[] | ActivityRateDetail;
};

type ActivityDuration = { value?: string | number; metric?: string } | string | number;

type ActivityModality = {
  code?: string;
  name?: string;
  duration?: ActivityDuration;
  /** "PAX" = price per person, "SERVICE" = price per booking. */
  amountUnitType?: string;
  amountsFrom?: ActivityAmount[] | ActivityAmount;
  rates?: ActivityRate[] | ActivityRate;
};

type ActivityFeature = { featureType?: string; description?: string };
type ActivityFeatureGroup = {
  groupCode?: string;
  included?: ActivityFeature[];
  excluded?: ActivityFeature[];
};
type ActivityImageUrl = { resource?: string; sizeType?: string; width?: number; height?: number };
type ActivityImage = { visualizationOrder?: number; urls?: ActivityImageUrl[] };

type ActivityContent = {
  description?: string;
  highligths?: string[];
  featureGroups?: ActivityFeatureGroup[];
  guidingOptions?: { guideType?: string; groupType?: string; included?: boolean };
  scheduling?: { duration?: { value?: number; metric?: string } };
  location?: {
    startingPoints?: Array<{ type?: string; meetingPoint?: { description?: string; address?: string } }>;
  };
  media?: { images?: ActivityImage[] };
  modalityName?: string;
  activityFactsheetType?: string;
  redeemInfo?: { comments?: Array<{ description?: string }> };
};

type Activity = {
  code?: string;
  activityCode?: string;
  name?: string;
  currency?: string;
  amountsFrom?: ActivityAmount[] | ActivityAmount;
  modalities?: ActivityModality[] | ActivityModality;
  modality?: ActivityModality;
  type?: string;
  content?: ActivityContent;
};

type ActivitiesResponse = {
  activities?: Activity[] | { activity?: Activity[] | Activity };
};

export type ActivitySearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

export type ActivitySearchParams = {
  city: string;
  country?: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  /** Max USD price per experience; sent to Hotelbeds as a priceTo filter (local currency). */
  maxBudgetUsd?: number;
  /** How many experiences to return (default 6). */
  limit?: number;
};

function num(value: string | number | undefined): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}

function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function activitiesOf(data: ActivitiesResponse | null | undefined): Activity[] {
  const raw = data?.activities;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return toArray(raw.activity);
}

function amountForPaxes(
  amounts: ActivityAmount[] | ActivityAmount | undefined,
  adults: number,
  children: number,
  unitType: string | undefined,
): number {
  const list = toArray(amounts);
  if (!list.length) return 0;
  const adultEntry = list.find((a) => (a.paxType ?? "").toUpperCase() === "ADULT") ?? list[0];
  const childEntry = list.find((a) => (a.paxType ?? "").toUpperCase() === "CHILD");
  // SERVICE-priced modalities (private tours, etc.) are a flat price per booking.
  if ((unitType ?? "").toUpperCase() === "SERVICE") {
    return num(adultEntry?.amount);
  }
  const adultTotal = num(adultEntry?.amount) * Math.max(1, adults);
  const childTotal = childEntry ? num(childEntry.amount) * Math.max(0, children) : 0;
  return adultTotal + childTotal;
}

function durationLabel(duration: ActivityDuration | undefined): string {
  if (duration === undefined || duration === null) return "";
  if (typeof duration === "number") return duration > 0 ? `${duration} day${duration === 1 ? "" : "s"}` : "";
  if (typeof duration === "string") return duration.trim();
  const value = num(duration.value);
  if (value <= 0) return "";
  const metric = (duration.metric ?? "").toUpperCase();
  if (metric === "HOURS" || metric === "HOUR") return `${value} hour${value === 1 ? "" : "s"}`;
  if (metric === "MINUTES" || metric === "MINUTE") return `${value} min`;
  // Hotelbeds sends DAYS=1 as a generic default for single-day activities, which
  // reads oddly on a walking tour — only show day durations when multi-day.
  if (metric === "DAYS" || metric === "DAY") return value > 1 ? `${value} days` : "";
  return `${value} ${metric.toLowerCase()}`.trim();
}

/** Best landscape image URL from an activity's media gallery. */
function pickActivityImages(images: ActivityImage[] | undefined, limit = 5): string[] {
  const urls: string[] = [];
  const ordered = [...(images ?? [])].sort(
    (a, b) => (a.visualizationOrder ?? 999) - (b.visualizationOrder ?? 999),
  );
  const preferred = ["XLARGE", "LARGE2", "LARGE", "MEDIUM"];
  for (const image of ordered) {
    if (!image.urls?.length) continue;
    const pick =
      preferred.map((size) => image.urls!.find((u) => (u.sizeType ?? "").toUpperCase() === size)).find(Boolean) ??
      image.urls[0];
    if (pick?.resource && !urls.includes(pick.resource)) urls.push(pick.resource);
    if (urls.length >= limit) break;
  }
  return urls;
}

function dedupeStrings(values: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const clean = (value ?? "").replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function activityIncludedExcluded(content: ActivityContent | undefined): {
  included: string[];
  excluded: string[];
} {
  const included: Array<string | undefined> = [];
  const excluded: Array<string | undefined> = [];
  for (const group of content?.featureGroups ?? []) {
    for (const item of group.included ?? []) included.push(item.description);
    for (const item of group.excluded ?? []) excluded.push(item.description);
  }
  const guide = content?.guidingOptions;
  if (guide?.included && guide.guideType) {
    const label =
      guide.guideType === "AUDIOGUIDE"
        ? "Audioguide"
        : guide.guideType === "TOURGUIDE"
          ? "Tour guide"
          : guide.guideType.toLowerCase();
    included.push(label);
  }
  return {
    included: dedupeStrings(included).slice(0, 8),
    excluded: dedupeStrings(excluded).slice(0, 6),
  };
}

function activityDuration(activity: Activity, modality: ActivityModality | undefined): string {
  const modalityDuration = durationLabel(modality?.duration);
  if (modalityDuration) return modalityDuration;
  const scheduling = activity.content?.scheduling?.duration;
  if (scheduling && num(scheduling.value) > 0) {
    return durationLabel({ value: scheduling.value, metric: scheduling.metric });
  }
  return "";
}

function modalityPrice(
  activity: Activity,
  modality: ActivityModality,
  adults: number,
  children: number,
): { amount: number; rateKey?: string; freeCancellation: boolean } {
  let amount = 0;
  let rateKey: string | undefined;
  let freeCancellation = false;

  for (const rate of toArray(modality.rates)) {
    for (const detail of toArray(rate.rateDetails)) {
      const total = num(detail.totalAmount?.amount);
      if (total > 0 && (!amount || total < amount)) {
        amount = total;
        rateKey = detail.rateKey;
        // Only the explicit flag means free cancellation; rateClass "NOR"/"NRF"
        // are both non-refundable classes in the Activities API.
        freeCancellation = rate.freeCancellation === true;
      }
    }
  }

  if (!amount) {
    amount = amountForPaxes(modality.amountsFrom, adults, children, modality.amountUnitType);
  }
  if (!amount) {
    amount = amountForPaxes(activity.amountsFrom, adults, children, modality.amountUnitType);
  }
  return { amount, rateKey, freeCancellation };
}

export async function searchActivities(params: ActivitySearchParams): Promise<ActivitySearchResult> {
  const codes = await resolveDestinationCodes(params.city, params.country);
  if (!codes.destination && !codes.coords) {
    return { ok: false, reason: "no_results", message: `No activity destination mapped for ${params.city}.` };
  }

  // Activities availability expects the GPS filter as an object with numeric
  // latitude/longitude (the comma-separated string form is rejected). GPS is
  // preferred because it works for every destination (catalog destination
  // codes are IATA airport codes, which do not exist for all cities, e.g. Rio).
  const filterItem = codes.coords
    ? {
        type: "gps",
        latitude: Number(codes.coords.lat.toFixed(4)),
        longitude: Number(codes.coords.lng.toFixed(4)),
      }
    : { type: "destination", value: codes.destination };

  const paxes = [
    ...Array.from({ length: Math.max(1, params.adults) }, () => ({ age: 30 })),
    ...Array.from({ length: Math.max(0, params.children) }, () => ({ age: 8 })),
  ];

  const maxLocal =
    params.maxBudgetUsd && params.maxBudgetUsd > 0
      ? usdToLocal(params.maxBudgetUsd, "EUR")
      : undefined;
  const limit = Math.max(1, Math.min(params.limit ?? 6, 10));

  const searchFilterItems = [
    filterItem,
    ...(maxLocal ? [{ type: "priceTo", value: String(maxLocal) }] : []),
  ];

  const body = {
    filters: [{ searchFilterItems }],
    from: params.checkIn,
    to: params.checkOut,
    paxes,
    language: "en",
    pagination: { itemsPerPage: 20, page: 1 },
    order: "PRICE",
  };

  const result = await hotelbedsFetch<ActivitiesResponse>("/activity-api/3.0/activities/availability", {
    method: "POST",
    body,
    cacheKey: `activities:${params.city.toLowerCase()}:${params.checkIn}:${params.checkOut}:${params.adults}:${params.children}:${maxLocal ?? "all"}:${limit}`,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const activities = activitiesOf(result.data);
  if (!activities.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No Hotelbeds experiences available in ${params.city} for those dates.`,
    };
  }

  const candidates: JourneyOption[] = [];
  for (const activity of activities) {
    const code = activity.code ?? activity.activityCode ?? "";
    const name = activity.name ?? "";
    if (!code || !name) continue;
    const modalities = toArray(activity.modalities ?? activity.modality);
    let best: { amount: number; rateKey?: string; freeCancellation: boolean; modality?: ActivityModality } | null = null;
    for (const modality of modalities) {
      const priced = modalityPrice(activity, modality, params.adults, params.children);
      if (priced.amount <= 0) continue;
      if (!best || priced.amount < best.amount) {
        best = { ...priced, modality };
      }
    }
    if (!best) continue;

    const converted = convertToUsd(best.amount, activity.currency ?? "EUR");
    const content = activity.content;
    const modalityName = best.modality?.name?.trim();
    const duration = activityDuration(activity, best.modality);
    const detailParts = [
      modalityName && modalityName.toLowerCase() !== name.toLowerCase() ? modalityName : "",
      duration && !(modalityName ?? "").toLowerCase().includes(duration.toLowerCase()) ? duration : "",
    ].filter(Boolean);

    const features = [best.freeCancellation ? "Free cancellation" : "Instant confirmation"].filter(Boolean);
    const description = stripHtml(content?.description);
    const images = pickActivityImages(content?.media?.images, 5);
    const { included, excluded } = activityIncludedExcluded(content);
    const highlights = dedupeStrings(content?.highligths ?? []).slice(0, 5);
    const perBooking = best.modality?.amountUnitType?.toUpperCase() === "SERVICE";
    const startingPoint = content?.location?.startingPoints?.[0];
    const meetingPoint =
      startingPoint?.meetingPoint?.address?.trim() ||
      startingPoint?.meetingPoint?.description?.trim() ||
      "";
    const guide = content?.guidingOptions;
    const guideLabel = guide?.included && guide.guideType
      ? guide.guideType === "AUDIOGUIDE"
        ? "Audioguide"
        : guide.guideType === "TOURGUIDE"
          ? guide.groupType === "PRIVATE"
            ? "Private guide"
            : "Tour guide"
          : guide.guideType
      : "";

    candidates.push({
      id: `hb-exp-${code}`,
      name: name.trim(),
      detail: detailParts.join(" · ") || `Live availability · ${params.city}`,
      price: converted.price,
      features,
      provider: "hotelbeds",
      source: "live",
      rateKey: best.rateKey,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [
        perBooking
          ? `${formatOriginalAmount(converted.originalPrice, converted.currency)} per booking`
          : `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ],
      description: description || undefined,
      images: images.length ? images : undefined,
      image: images[0],
      highlights: highlights.length ? highlights : undefined,
      included: included.length ? included : undefined,
      excluded: excluded.length ? excluded : undefined,
      cancellation: best.freeCancellation ? "Free cancellation" : "Non-refundable",
      facts: [
        duration ? { label: "Duration", value: duration } : null,
        guideLabel ? { label: "Guide", value: guideLabel } : null,
        startingPoint?.type === "HOTEL_PICKUP"
          ? { label: "Pickup", value: "Hotel pick-up available" }
          : meetingPoint
            ? { label: "Meeting point", value: meetingPoint }
            : null,
        modalityName ? { label: "Option", value: modalityName } : null,
        { label: "Price basis", value: perBooking ? "Per booking" : `Per person · ${params.adults} adult${params.adults === 1 ? "" : "s"}` },
        { label: "Dates", value: `${params.checkIn} → ${params.checkOut}` },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    });
  }

  if (!candidates.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No priced Hotelbeds experiences found in ${params.city}.`,
    };
  }

  const sorted = [...candidates].sort((a, b) => a.price - b.price);
  // Keep affordable options first; cap to `limit`.
  const picks = sorted.slice(0, limit);
  if (picks[0]) picks[0].tag = "Lowest price";
  if (picks[1]) picks[1].tag = "Best value";

  return { ok: true, options: picks, cached: result.cached };
}
