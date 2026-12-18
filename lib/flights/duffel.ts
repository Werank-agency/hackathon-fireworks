import "server-only";

import { cacheGet, cacheSet, cacheSingleflight, DEFAULT_TTL_MS } from "@/lib/hotelbeds/cache";
import { resolveDestinationCodes } from "@/lib/hotelbeds/codes";
import { convertToUsd, formatOriginalAmount } from "@/lib/hotelbeds/currency";
import { originAirportCode } from "@/lib/airports";
import { airportByIata, airportForCity } from "@/lib/airports-dataset";
import type { FlightLeg, FlightSegment, JourneyOption } from "@/lib/journey-types";

export { originAirportCode } from "@/lib/airports";

/**
 * Duffel flights integration (test mode by default).
 *
 * Flow (2 requests, both cheap):
 *  1. POST /air/offer_requests?return_offers=false  -> returns an offer request id
 *     (we skip inline offers: they are ~10 MB for a round trip).
 *  2. GET  /air/offers?offer_request_id=...&limit=20&sort=total_amount&order=asc
 *     -> the cheapest offers, already sorted, ~60 KB.
 *
 * Results are cached for 6h and concurrent identical searches are deduplicated
 * (singleflight), the same way the Hotelbeds suites are.
 */

const DUFFEL_BASE = "https://api.duffel.com";

export type FlightSearchParams = {
  origin: string;
  city: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  /** Max USD price for the whole round trip (budget-aware shortlist). */
  maxBudgetUsd?: number;
  /** How many flight options to return (default 4). */
  limit?: number;
};

export type FlightSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

/* ---------------------------------- Duffel types ---------------------------------- */

type DuffelAirline = {
  iata_code?: string;
  name?: string;
  logo_symbol_url?: string;
  logo_lockup_url?: string;
};

type DuffelBaggage = { quantity?: number; type?: string };

type DuffelSegmentPassenger = {
  baggages?: DuffelBaggage[];
  cabin_class_marketing_name?: string;
  cabin?: { name?: string; marketing_name?: string };
};

type DuffelSegment = {
  departing_at?: string;
  arriving_at?: string;
  origin?: { iata_code?: string; name?: string; city_name?: string };
  destination?: { iata_code?: string; name?: string; city_name?: string };
  operating_carrier?: DuffelAirline;
  marketing_carrier?: DuffelAirline;
  operating_carrier_flight_number?: string;
  aircraft?: { name?: string } | null;
  stops?: unknown[];
  duration?: string;
  passengers?: DuffelSegmentPassenger[];
};

type DuffelSlice = {
  origin?: { iata_code?: string; city_name?: string };
  destination?: { iata_code?: string; city_name?: string };
  duration?: string;
  fare_brand_name?: string;
  segments?: DuffelSegment[];
};

type DuffelConditions = {
  refund_before_departure?: { allowed?: boolean; penalty_amount?: string | null; penalty_currency?: string | null };
  change_before_departure?: { allowed?: boolean; penalty_amount?: string | null; penalty_currency?: string | null };
};

type DuffelOffer = {
  id?: string;
  total_amount?: string;
  total_currency?: string;
  base_amount?: string;
  tax_amount?: string;
  owner?: DuffelAirline;
  slices?: DuffelSlice[];
  conditions?: DuffelConditions;
  total_emissions_kg?: string;
  expires_at?: string;
};

// (kept as a single type alias so the helper signatures below stay readable)

type DuffelOfferRequestResponse = {
  data?: { id?: string };
  errors?: Array<{ message?: string; title?: string }>;
};

type DuffelOffersResponse = {
  data?: DuffelOffer[];
  errors?: Array<{ message?: string; title?: string }>;
};

/* ---------------------------------- helpers ---------------------------------- */

function num(value: string | number | undefined): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}

function duffelHeaders(): Record<string, string> | null {
  const apiKey = process.env.DUFFEL_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    Authorization: `Bearer ${apiKey}`,
    "Duffel-Version": process.env.DUFFEL_API_VERSION?.trim() || "v2",
    "Content-Type": "application/json",
    Accept: "application/json",
    "Accept-Encoding": "gzip",
  };
}

/** ISO-8601 duration ("PT2H40M", "P1DT4H") -> minutes. */
function durationMinutes(iso: string | undefined): number {
  if (!iso) return 0;
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(iso);
  if (!match) return 0;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const mins = Number(match[3] ?? 0);
  return days * 24 * 60 + hours * 60 + mins;
}

function formatDuration(minutes: number): string {
  if (minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function clockTime(iso: string | undefined): string {
  if (!iso) return "";
  const match = /T(\d{2}:\d{2})/.exec(iso);
  return match ? match[1] : "";
}

function dayLabel(iso: string | undefined): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}

function slicesOf(offer: DuffelOffer): DuffelSlice[] {
  return offer.slices ?? [];
}

/** Checks the first passenger's baggages across the first slice (checked bags included?). */
function checkedBagCount(offer: DuffelOffer): number {
  const segments = slicesOf(offer)[0]?.segments ?? [];
  if (!segments.length) return 0;
  const bags = segments[0]?.passengers?.[0]?.baggages ?? [];
  const checked = bags.find((b) => (b.type ?? "").toLowerCase() === "checked");
  return checked?.quantity ?? 0;
}

function stopCount(slice: DuffelSlice | undefined): number {
  const segments = slice?.segments ?? [];
  // Duffel returns one segment per leg; stops sit inside each segment.
  const stopsInSegments = segments.reduce((sum, seg) => sum + (seg.stops?.length ?? 0), 0);
  return Math.max(0, segments.length - 1 + stopsInSegments);
}

function cancellationSummary(offer: DuffelOffer): { label: string; changeable: boolean; refundable: boolean } {
  const refund = offer.conditions?.refund_before_departure;
  const change = offer.conditions?.change_before_departure;
  const refundable = Boolean(refund?.allowed);
  const changeable = Boolean(change?.allowed);
  const refundPenalty = num(refund?.penalty_amount ?? undefined);
  const changePenalty = num(change?.penalty_amount ?? undefined);
  if (refundable && refundPenalty <= 0) return { label: "Free cancellation", changeable, refundable };
  if (refundable) return { label: "Refundable (fee)", changeable, refundable };
  if (changeable) return { label: changePenalty > 0 ? "Changes allowed (fee)" : "Free changes", changeable, refundable };
  return { label: "Non-refundable", changeable, refundable };
}

/** Converts a Duffel slice into a timeline leg (segments with local times + airports). */
function buildLeg(slice: DuffelSlice | undefined, direction: FlightLeg["direction"]): FlightLeg | null {
  const segments = slice?.segments ?? [];
  if (!segments.length) return null;
  const mapped: FlightSegment[] = segments.map((seg) => ({
    fromCode: seg.origin?.iata_code ?? "",
    fromCity: seg.origin?.city_name ?? undefined,
    fromName: seg.origin?.name ?? undefined,
    toCode: seg.destination?.iata_code ?? "",
    toCity: seg.destination?.city_name ?? undefined,
    toName: seg.destination?.name ?? undefined,
    departAt: seg.departing_at ?? "",
    arriveAt: seg.arriving_at ?? "",
    durationMinutes: durationMinutes(seg.duration),
    carrier: seg.marketing_carrier?.name ?? seg.operating_carrier?.name ?? undefined,
    carrierCode: seg.marketing_carrier?.iata_code ?? seg.operating_carrier?.iata_code ?? undefined,
    flightNumber: seg.operating_carrier_flight_number ?? undefined,
  }));
  const first = mapped[0];
  return {
    direction,
    date: (first.departAt.split("T")[0] ?? "").trim(),
    durationMinutes: durationMinutes(slice?.duration),
    segments: mapped,
  };
}

/** Human date label like "Sat 16 Jan" for a local ISO date. */
function flightDateLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

/** Compact leg summary: "LON 07:15 → LIS 10:15 · 3h" (with stop codes for connections). */
function legSummary(leg: FlightLeg | null): string {
  if (!leg || !leg.segments.length) return "";
  const first = leg.segments[0];
  const last = leg.segments[leg.segments.length - 1];
  const via = leg.segments
    .slice(0, -1)
    .map((seg) => seg.toCode)
    .filter(Boolean);
  const stops = via.length ? ` via ${via.join(", ")}` : "";
  const time = `${clockTime(first.departAt)} → ${clockTime(last.arriveAt)}`;
  return `${first.fromCode} ${time} ${last.toCode} · ${formatDuration(leg.durationMinutes)}${stops}`;
}

/** Picks up to `limit` offers spread across the affordable price range. */
function pickOffers(offers: DuffelOffer[], limit: number, maxUsd?: number): DuffelOffer[] {
  const priced = offers
    .map((offer) => ({
      offer,
      price: convertToUsd(num(offer.total_amount), offer.total_currency ?? "GBP").price,
    }))
    .sort((a, b) => a.price - b.price);

  const affordable = maxUsd && maxUsd > 0 ? priced.filter((p) => p.price <= maxUsd) : priced;
  const pool = affordable.length ? affordable : priced.slice(0, Math.max(1, limit));
  if (pool.length <= limit) return pool.map((p) => p.offer);

  const picks: DuffelOffer[] = [];
  for (let i = 0; i < limit; i++) {
    const index = Math.round((i * (pool.length - 1)) / (limit - 1));
    const candidate = pool[index]?.offer;
    if (candidate && !picks.includes(candidate)) picks.push(candidate);
  }
  for (const entry of pool) {
    if (picks.length >= limit) break;
    if (!picks.includes(entry.offer)) picks.push(entry.offer);
  }
  return picks;
}

/* ---------------------------------- search ---------------------------------- */

/** Resolves a free-text origin to an IATA airport code: IATA passthrough, catalog, dataset, else LON. */
export function resolveOriginAirport(origin: string): string {
  const text = origin.trim();
  if (!text) return "LON";
  const raw = text.toUpperCase();
  if (/^[A-Z]{3}$/.test(raw) && airportByIata(raw)) return raw;
  const mapped = originAirportCode(text);
  // originAirportCode falls back to LON; prefer a dataset match for unknown places.
  if (mapped !== "LON") return mapped;
  const cityPart = text.split(",")[0]?.trim() || text;
  const hit = airportForCity(cityPart) ?? airportForCity(text);
  if (hit) return hit.iata;
  const near = nearestFromText(text);
  return near ?? "LON";
}

function nearestFromText(text: string): string | null {
  // e.g. "Stroud Green, Greater London" -> dataset city "london"
  const lower = text.toLowerCase();
  if (/\blondon\b/.test(lower)) return "LHR";
  if (/\bmanchester\b/.test(lower)) return "MAN";
  if (/\bbirmingham\b/.test(lower)) return "BHX";
  if (/\bedinburgh\b/.test(lower)) return "EDI";
  return null;
}

export async function searchFlights(params: FlightSearchParams): Promise<FlightSearchResult> {
  const headers = duffelHeaders();
  if (!headers) {
    return { ok: false, reason: "unauthorized", message: "Duffel API key is not configured." };
  }

  const origin = resolveOriginAirport(params.origin);
  const codes = await resolveDestinationCodes(params.city);
  const destination = codes.airport;
  if (!destination) {
    return { ok: false, reason: "no_results", message: `No airport code mapped for ${params.city}.` };
  }
  if (origin === destination) {
    return { ok: false, reason: "no_results", message: "Origin and destination airports are the same." };
  }

  const limit = Math.max(1, Math.min(params.limit ?? 4, 8));
  // v2: flight options now carry structured `flightLegs` for the itinerary UI.
  const cacheKey = `duffel:flights:v2:${origin}:${destination}:${params.checkIn}:${params.checkOut}:${params.adults}:${params.children}:${limit}`;
  const hit = cacheGet<JourneyOption[]>(cacheKey);
  if (hit) return { ok: true, options: hit.value, cached: true };

  return cacheSingleflight(cacheKey, async () => {
    const again = cacheGet<JourneyOption[]>(cacheKey);
    if (again) return { ok: true as const, options: again.value, cached: true };

    const passengers = [
      ...Array.from({ length: Math.max(1, params.adults) }, () => ({ type: "adult" as const })),
      ...Array.from({ length: Math.max(0, params.children) }, () => ({ type: "child" as const })),
    ];

    const body = {
      data: {
        cabin_class: "economy",
        slices: [
          { origin, destination, departure_date: params.checkIn },
          { origin: destination, destination: origin, departure_date: params.checkOut },
        ],
        passengers,
      },
    };

    try {
      // 1) Create the offer request without inline offers (keeps the response tiny).
      const requestRes = await fetch(`${DUFFEL_BASE}/air/offer_requests?return_offers=false`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const requestJson = (await requestRes.json()) as DuffelOfferRequestResponse;
      if (!requestRes.ok) {
        const message = requestJson.errors?.[0]?.message ?? requestRes.statusText;
        if (requestRes.status === 401) {
          return { ok: false as const, reason: "unauthorized", message: "Duffel rejected the API token." };
        }
        if (requestRes.status === 429) {
          return { ok: false as const, reason: "rate_limited", message: "Duffel rate limit reached." };
        }
        return { ok: false as const, reason: "no_results", message: message || "Duffel flight search failed." };
      }
      const requestId = requestJson.data?.id;
      if (!requestId) {
        return { ok: false as const, reason: "no_results", message: "Duffel did not return an offer request id." };
      }

      // 2) Fetch the cheapest offers for that request.
      const offersRes = await fetch(
        `${DUFFEL_BASE}/air/offers?offer_request_id=${encodeURIComponent(requestId)}&limit=${Math.max(limit * 4, 20)}&sort=total_amount&order=asc`,
        { headers, cache: "no-store" },
      );
      const offersJson = (await offersRes.json()) as DuffelOffersResponse;
      if (!offersRes.ok) {
        const message = offersJson.errors?.[0]?.message ?? offersRes.statusText;
        return { ok: false as const, reason: "network", message: message || "Could not load Duffel offers." };
      }

      const offers = offersJson.data ?? [];
      if (!offers.length) {
        return {
          ok: false as const,
          reason: "no_results",
          message: `No Duffel flights found from ${origin} to ${destination} on those dates.`,
        };
      }

      const picked = pickOffers(offers, limit, params.maxBudgetUsd);
      const options: JourneyOption[] = [];

      for (const offer of picked) {
        const slices = slicesOf(offer);
        const outbound = slices[0];
        const inbound = slices[1];
        const outSegments = outbound?.segments ?? [];
        const firstSeg = outSegments[0];
        const airline = offer.owner ?? firstSeg?.marketing_carrier ?? firstSeg?.operating_carrier;
        const airlineName = airline?.name ?? "Airline";
        const outStops = stopCount(outbound);
        const outDuration = formatDuration(durationMinutes(outbound?.duration));
        const inDuration = formatDuration(durationMinutes(inbound?.duration));
        const converted = convertToUsd(num(offer.total_amount), offer.total_currency ?? "GBP");
        const bags = checkedBagCount(offer);
        const cancel = cancellationSummary(offer);
        const inFirst = inbound?.segments?.[0];
        const outboundLeg = buildLeg(outbound, "outbound");
        const returnLeg = buildLeg(inbound, "return");
        const flightLegs = [outboundLeg, returnLeg].filter((leg): leg is FlightLeg => Boolean(leg));
        const outDateLabel = outboundLeg ? flightDateLabel(outboundLeg.date) : dayLabel(firstSeg?.departing_at);
        const inDateLabel = returnLeg ? flightDateLabel(returnLeg.date) : dayLabel(inFirst?.departing_at);

        const features = [
          outStops === 0 ? "Nonstop" : `${outStops} stop${outStops === 1 ? "" : "s"}`,
          bags > 0 ? `${bags} checked bag${bags === 1 ? "" : "s"}` : "Carry-on only",
          cancel.label,
        ];

        const meta = [
          `Out ${outDateLabel} · ${outDuration}`,
          inbound ? `Return ${inDateLabel} · ${inDuration}` : "One way",
          offer.total_emissions_kg ? `${num(offer.total_emissions_kg)} kg CO₂` : "",
          `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
        ].filter(Boolean);

        const facts = [
          { label: "Airline", value: airlineName },
          { label: "Outbound", value: outboundLeg ? `${flightDateLabel(outboundLeg.date)} · ${legSummary(outboundLeg)}` : "" },
          { label: "Return", value: returnLeg ? `${flightDateLabel(returnLeg.date)} · ${legSummary(returnLeg)}` : "One way" },
          { label: "Fare brand", value: outbound?.fare_brand_name ?? "Economy" },
          { label: "Cabin", value: "Economy" },
          { label: "Baggage", value: bags > 0 ? `${bags} checked bag${bags === 1 ? "" : "s"} included` : "Carry-on only" },
          { label: "Changes", value: cancel.changeable ? `Allowed${offer.conditions?.change_before_departure?.penalty_amount ? ` (${formatOriginalAmount(num(offer.conditions.change_before_departure.penalty_amount), offer.conditions.change_before_departure.penalty_currency ?? converted.currency)} fee)` : ""}` : "Not allowed" },
          { label: "Refund", value: cancel.refundable ? `Allowed${offer.conditions?.refund_before_departure?.penalty_amount ? ` (${formatOriginalAmount(num(offer.conditions.refund_before_departure.penalty_amount), offer.conditions.refund_before_departure.penalty_currency ?? converted.currency)} fee)` : ""}` : "Non-refundable" },
          { label: "Passengers", value: `${Math.max(1, params.adults)} adult${params.adults === 1 ? "" : "s"}${params.children ? `, ${params.children} child${params.children === 1 ? "" : "ren"}` : ""}` },
        ];

        options.push({
          id: `duffel-flight-${offer.id ?? options.length}`,
          name: `${airlineName} · ${outStops === 0 ? "Nonstop" : `${outStops} stop${outStops === 1 ? "" : "s"}`}`,
          detail: outboundLeg && returnLeg
            ? `Out ${outDateLabel} · Return ${inDateLabel}`
            : outboundLeg
              ? `Out ${outDateLabel} · one way`
              : `${origin} → ${destination}`,
          price: converted.price,
          features,
          provider: "duffel" as never,
          source: "live",
          rateKey: offer.id,
          currency: converted.currency,
          originalPrice: converted.originalPrice,
          meta,
          image: airline?.logo_lockup_url ?? airline?.logo_symbol_url,
          imageFit: "contain",
          description: `${airlineName} round trip ${origin} → ${destination}${inbound ? ` and back` : ""} · ${outbound?.fare_brand_name ?? "Economy"} fare · ${bags > 0 ? `${bags} checked bag${bags === 1 ? "" : "s"} included` : "carry-on only"}.`,
          cancellation: cancel.label,
          facts: facts.filter((f) => f.value),
          flightLegs,
        });
      }

      if (options.length) {
        options[0].tag = "Lowest price";
        if (options[1]) options[1].tag = "Best value";
      }

      cacheSet(cacheKey, options, DEFAULT_TTL_MS);
      return { ok: true as const, options, cached: false };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not reach Duffel.";
      return { ok: false as const, reason: "network", message };
    }
  });
}
