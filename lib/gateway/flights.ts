import "server-only";

import { gatewayGet } from "@/lib/gateway/client";
import { childrenAgesParam, takeCheapest } from "@/lib/gateway/party";
import { currencyFromFormatted, resolveFlightCity } from "@/lib/gateway/places";
import { convertToUsd, formatOriginalAmount } from "@/lib/inventory/currency";
import { originAirportCode } from "@/lib/airports";
import { airportByIata, airportForCity } from "@/lib/airports-dataset";
import type { FlightLeg, FlightSegment, JourneyOption } from "@/lib/journey-types";

export type FlightSearchParams = {
  origin: string;
  city: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  /** Explicit child ages 0–17; otherwise defaults each child to age 8. */
  childAges?: number[];
  maxBudgetUsd?: number;
  limit?: number;
};

export type FlightSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

type SkyPlace = { code?: string; name?: string; city?: string; country?: string };
type SkyCarrier = { name?: string; code?: string; logoUrl?: string };
type SkyFlight = {
  flightNumber?: string;
  airline?: string;
  airlineCode?: string;
  airlineLogoUrl?: string;
  origin?: SkyPlace;
  destination?: SkyPlace;
  departure?: string;
  arrival?: string;
  durationMinutes?: number;
};
type SkyLeg = {
  origin?: SkyPlace;
  destination?: SkyPlace;
  departure?: string;
  arrival?: string;
  durationMinutes?: number;
  stops?: number;
  carriers?: SkyCarrier[];
  flights?: SkyFlight[];
};
type SkyItinerary = {
  id?: string;
  bestPrice?: number;
  bestPriceFormatted?: string;
  score?: number;
  selfTransfer?: boolean;
  legs?: SkyLeg[];
  farePolicy?: { isChangeAllowed?: boolean; isCancellationAllowed?: boolean };
  emissions?: { amount?: number; unit?: string };
};

type FlightsSearchData = {
  status?: string;
  count?: number;
  budget?: number | null;
  cheapest?: SkyItinerary | null;
  itineraries?: SkyItinerary[];
};

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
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

function flightDateLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function buildLeg(leg: SkyLeg | undefined, direction: FlightLeg["direction"]): FlightLeg | null {
  const flights = leg?.flights ?? [];
  if (!flights.length && !leg?.departure) return null;

  const segments: FlightSegment[] =
    flights.length > 0
      ? flights.map((f) => ({
          fromCode: f.origin?.code ?? "",
          fromCity: f.origin?.city,
          fromName: f.origin?.name,
          toCode: f.destination?.code ?? "",
          toCity: f.destination?.city,
          toName: f.destination?.name,
          departAt: f.departure ?? "",
          arriveAt: f.arrival ?? "",
          durationMinutes: num(f.durationMinutes) || undefined,
          carrier: f.airline,
          carrierCode: f.airlineCode,
          flightNumber: f.flightNumber,
        }))
      : [
          {
            fromCode: leg?.origin?.code ?? "",
            fromCity: leg?.origin?.city,
            fromName: leg?.origin?.name,
            toCode: leg?.destination?.code ?? "",
            toCity: leg?.destination?.city,
            toName: leg?.destination?.name,
            departAt: leg?.departure ?? "",
            arriveAt: leg?.arrival ?? "",
            durationMinutes: num(leg?.durationMinutes) || undefined,
            carrier: leg?.carriers?.[0]?.name,
            carrierCode: leg?.carriers?.[0]?.code,
          },
        ];

  const first = segments[0];
  return {
    direction,
    date: (first.departAt.split("T")[0] ?? "").trim(),
    durationMinutes: num(leg?.durationMinutes),
    segments,
  };
}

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

function pickItineraries(items: SkyItinerary[], limit: number, maxUsd?: number): SkyItinerary[] {
  const priced = items
    .map((it) => {
      const currency = currencyFromFormatted(it.bestPriceFormatted);
      const price = convertToUsd(num(it.bestPrice), currency).price;
      return { item: it, price };
    })
    .filter((p) => p.price > 0);
  return takeCheapest(priced, limit, maxUsd);
}

/** Resolves a free-text origin to an IATA airport / city code for display + transfers. */
export function resolveOriginAirport(origin: string): string {
  const text = origin.trim();
  if (!text) return "LON";
  const raw = text.toUpperCase();
  if (/^[A-Z]{3}$/.test(raw) && airportByIata(raw)) return raw;
  const mapped = originAirportCode(text);
  if (mapped !== "LON") return mapped;
  const cityPart = text.split(",")[0]?.trim() || text;
  const hit = airportForCity(cityPart) ?? airportForCity(text);
  if (hit) return hit.iata;
  const lower = text.toLowerCase();
  if (/\blondon\b/.test(lower)) return "LHR";
  if (/\bmanchester\b/.test(lower)) return "MAN";
  if (/\bbirmingham\b/.test(lower)) return "BHX";
  if (/\bedinburgh\b/.test(lower)) return "EDI";
  return "LON";
}

export async function searchFlights(params: FlightSearchParams): Promise<FlightSearchResult> {
  const [origin, destination] = await Promise.all([
    resolveFlightCity(params.origin.trim() || "London"),
    resolveFlightCity(params.city.trim()),
  ]);
  if (!destination) {
    return { ok: false, reason: "no_results", message: "Destination city is required." };
  }

  const limit = Math.max(1, Math.min(params.limit ?? 16, 20));
  const adults = Math.max(1, params.adults);
  const children = childrenAgesParam(params.children, params.childAges);
  // Flights already come back cheapest-first. Skip the API budget filter so a
  // tight cap cannot empty the list or force a second slow request.
  // Origin and destination are city names (Ukraine → Kyiv, UK → London).
  const cacheKey = `gw:flights:v5:${origin}:${destination}:${params.checkIn}:${params.checkOut}:${adults}:${children ?? 0}:${limit}`;
  const query = {
    origin,
    destination,
    outbound: params.checkIn,
    inbound: params.checkOut,
    adults,
    children,
    cabinClass: "ECONOMY",
  };

  let result = await gatewayGet<FlightsSearchData>("/flights/search", { query, cacheKey });
  // An empty payload is sometimes a transient gateway response. Don't keep it,
  // and try once more before falling back to sample fares.
  if (result.ok && !(result.data?.itineraries?.length)) {
    result = await gatewayGet<FlightsSearchData>("/flights/search", {
      query,
      cacheKey: `${cacheKey}:retry`,
      noCache: true,
    });
  }

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const itineraries = result.data?.itineraries ?? [];
  if (!itineraries.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No flights found from ${origin} to ${destination} on those dates.`,
    };
  }

  const picked = pickItineraries(itineraries, limit, params.maxBudgetUsd);
  const options: JourneyOption[] = [];

  for (const it of picked) {
    const legs = it.legs ?? [];
    const outbound = legs[0];
    const inbound = legs[1];
    const outStops = num(outbound?.stops);
    const carriers = outbound?.carriers ?? [];
    const airlineName = carriers[0]?.name ?? outbound?.flights?.[0]?.airline ?? "Airline";
    const logo = carriers[0]?.logoUrl ?? outbound?.flights?.[0]?.airlineLogoUrl;
    const currency = currencyFromFormatted(it.bestPriceFormatted);
    const converted = convertToUsd(num(it.bestPrice), currency);
    const outboundLeg = buildLeg(outbound, "outbound");
    const returnLeg = buildLeg(inbound, "return");
    const flightLegs = [outboundLeg, returnLeg].filter((leg): leg is FlightLeg => Boolean(leg));
    const outDateLabel = outboundLeg ? flightDateLabel(outboundLeg.date) : "";
    const inDateLabel = returnLeg ? flightDateLabel(returnLeg.date) : "";
    const outDuration = formatDuration(num(outbound?.durationMinutes));
    const inDuration = formatDuration(num(inbound?.durationMinutes));
    const cancel =
      it.farePolicy?.isCancellationAllowed === true
        ? "Free cancellation"
        : it.farePolicy?.isChangeAllowed === true
          ? "Changes allowed"
          : "Non-refundable";

    const features = [
      outStops === 0 ? "Nonstop" : `${outStops} stop${outStops === 1 ? "" : "s"}`,
      cancel,
      it.selfTransfer ? "Self-transfer" : "",
    ].filter(Boolean);

    const meta = [
      outDateLabel ? `Out ${outDateLabel} · ${outDuration}` : outDuration,
      inbound ? `Return ${inDateLabel} · ${inDuration}` : "One way",
      it.emissions?.amount ? `${it.emissions.amount} ${it.emissions.unit ?? "kg"} CO₂` : "",
      `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
    ].filter(Boolean);

    options.push({
      id: `fw-flight-${it.id ?? options.length}`,
      name: `${airlineName} · ${outStops === 0 ? "Nonstop" : `${outStops} stop${outStops === 1 ? "" : "s"}`}`,
      detail:
        outboundLeg && returnLeg
          ? `Out ${outDateLabel} · Return ${inDateLabel}`
          : outboundLeg
            ? `Out ${outDateLabel} · one way`
            : `${origin} → ${destination}`,
      price: converted.price,
      features,
      provider: "live",
      source: "live",
      rateKey: it.id,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta,
      image: logo,
      imageFit: "contain",
      description: `${airlineName} round trip ${origin} → ${destination}${inbound ? " and back" : ""} · Economy.`,
      cancellation: cancel,
      facts: [
        { label: "Airline", value: airlineName },
        {
          label: "Outbound",
          value: outboundLeg ? `${flightDateLabel(outboundLeg.date)} · ${legSummary(outboundLeg)}` : "",
        },
        {
          label: "Return",
          value: returnLeg ? `${flightDateLabel(returnLeg.date)} · ${legSummary(returnLeg)}` : "One way",
        },
        { label: "Cabin", value: "Economy" },
        { label: "Changes", value: it.farePolicy?.isChangeAllowed ? "Allowed" : "Not allowed" },
        { label: "Refund", value: it.farePolicy?.isCancellationAllowed ? "Allowed" : "Non-refundable" },
        {
          label: "Passengers",
          value: `${adults} adult${adults === 1 ? "" : "s"}${params.children ? `, ${params.children} child${params.children === 1 ? "" : "ren"}` : ""}`,
        },
      ].filter((f) => f.value),
      flightLegs,
    });
  }

  if (options.length) {
    options[0].tag = "Lowest price";
    if (options[1]) options[1].tag = "Best value";
  }

  return { ok: true, options, cached: result.cached };
}
