import "server-only";

import { gatewayGet } from "@/lib/gateway/client";
import { budgetQueryValue, takeCheapest, takeSpread } from "@/lib/gateway/party";
import { resolveCarPickupId } from "@/lib/gateway/places";
import { convertToUsd, formatOriginalAmount } from "@/lib/inventory/currency";
import type { JourneyOption, TransferLeg } from "@/lib/journey-types";

export type CarSearchParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  pickupQuery?: string;
  pickupAt?: string;
  dropoffAt?: string;
  maxBudgetUsd?: number;
  limit?: number;
  /** Sample across the budget instead of only the cheapest quotes. */
  spread?: boolean;
  hotelLabel?: string;
  destinationAirport?: string;
};

export type CarSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

type CarQuote = {
  id?: string;
  providerName?: string;
  providerRating?: number;
  supplier?: string;
  car?: {
    name?: string;
    originalName?: string;
    sipp?: string;
    seats?: number;
    bags?: number;
    doors?: string | number;
    airConditioning?: boolean;
    transmission?: string;
    fuelType?: string;
    imageUrl?: string;
  };
  price?: number;
  currency?: string;
  payType?: string;
  fuelPolicy?: string;
  pickupType?: string;
  features?: {
    freeCancellation?: boolean;
    freeCollisionWaiver?: boolean;
    theftProtection?: boolean;
    unlimitedMileage?: boolean;
  };
  deeplink?: string;
};

type CarsSearchData = {
  status?: string;
  count?: number;
  quotes?: CarQuote[];
  currency?: string;
};

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}

function midday(date: string, hour = 10): string {
  const day = date.slice(0, 10);
  return `${day}T${String(hour).padStart(2, "0")}:00`;
}

function pickQuotes(quotes: CarQuote[], limit: number, maxUsd?: number, spread = false): CarQuote[] {
  const priced = quotes
    .map((q) => ({
      item: q,
      price: convertToUsd(num(q.price), q.currency || "GBP").price,
    }))
    .filter((p) => p.price > 0);

  // Prefer distinct car models. A budget change samples the whole cap, not only the cheapest.
  const cheapest = spread
    ? takeSpread(priced, Math.max(limit * 3, limit), maxUsd)
    : takeCheapest(priced, Math.max(limit * 3, limit), maxUsd);
  const picks: CarQuote[] = [];
  const names = new Set<string>();
  for (const quote of cheapest) {
    if (picks.length >= limit) break;
    const name = (quote.car?.name || "").toLowerCase();
    if (name && names.has(name)) continue;
    picks.push(quote);
    if (name) names.add(name);
  }
  for (const quote of cheapest) {
    if (picks.length >= limit) break;
    if (!picks.includes(quote)) picks.push(quote);
  }
  return picks;
}

function buildTransferLegs(params: {
  airport: string;
  hotel: string;
  checkIn: string;
  checkOut: string;
  vehicle: string;
  halfPrice: number;
  currency: string;
}): TransferLeg[] {
  return [
    {
      direction: "outbound",
      route: `${params.airport} → ${params.hotel}`,
      from: `${params.airport} arrivals`,
      to: params.hotel,
      dateTime: midday(params.checkIn, 14),
      service: "Airport pickup",
      vehicle: params.vehicle,
      price: params.halfPrice,
      currency: params.currency,
    },
    {
      direction: "return",
      route: `${params.hotel} → ${params.airport}`,
      from: params.hotel,
      to: `${params.airport} departures`,
      dateTime: midday(params.checkOut, 10),
      service: "Hotel pickup",
      vehicle: params.vehicle,
      price: params.halfPrice,
      currency: params.currency,
    },
  ];
}

export async function searchCarHire(params: CarSearchParams): Promise<CarSearchResult> {
  const pickupQuery = params.pickupQuery?.trim() || params.city;
  const pickup = await resolveCarPickupId(pickupQuery, "Airport");
  const fallback = pickup ? null : await resolveCarPickupId(params.city, "City");
  const place = pickup ?? fallback;
  if (!place) {
    return {
      ok: false,
      reason: "no_results",
      message: `Could not resolve a car-hire location for ${pickupQuery}.`,
    };
  }

  const pickupAt = params.pickupAt || midday(params.checkIn, 10);
  const dropoffAt = params.dropoffAt || midday(params.checkOut, 10);
  const budget = budgetQueryValue(params.maxBudgetUsd);
  const limit = Math.max(1, Math.min(params.limit ?? 15, 20));
  const spread = params.spread === true;
  const cacheKey = `gw:cars:v2:${place.entityId}:${pickupAt}:${dropoffAt}:${budget ?? "all"}:${limit}${spread ? ":spread" : ""}`;

  const runSearch = (budgetCap?: number) =>
    gatewayGet<CarsSearchData>("/cars/search", {
      query: {
        pickup: place.entityId,
        pickupAt,
        dropoffAt,
        driverAge: 30,
        limit,
        cheapest: spread ? undefined : true,
        budget: budgetCap,
      },
      cacheKey: budgetCap
        ? cacheKey
        : `gw:cars:v2:${place.entityId}:${pickupAt}:${dropoffAt}:all:${limit}${spread ? ":spread" : ""}`,
    });

  let result = await runSearch(budget);
  if (result.ok && !(result.data?.quotes?.length) && budget) {
    result = await runSearch(undefined);
  }

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const quotes = result.data?.quotes ?? [];
  if (!quotes.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No car hire quotes found near ${params.city}.`,
    };
  }

  const picked = pickQuotes(quotes, limit, params.maxBudgetUsd, spread);
  const airportLabel = params.destinationAirport || place.skyCode || place.name;
  const hotelLabel = params.hotelLabel || params.city;

  const options: JourneyOption[] = picked.map((quote, index) => {
    const car = quote.car;
    const carName = car?.name || car?.originalName || "Car hire";
    const currency = quote.currency || "GBP";
    const converted = convertToUsd(num(quote.price), currency);
    const freeCancel = Boolean(quote.features?.freeCancellation);
    const seats = car?.seats;
    const bags = car?.bags;
    const transmission = car?.transmission;
    const image = car?.imageUrl;
    const features = [
      freeCancel ? "Free cancellation" : "",
      quote.features?.unlimitedMileage ? "Unlimited mileage" : "",
      quote.features?.freeCollisionWaiver ? "Collision waiver" : "",
      car?.airConditioning ? "Air conditioning" : "",
      transmission ? `${transmission} transmission` : "",
    ].filter(Boolean);

    const half = Math.max(1, Math.round(converted.price / 2));
    const transferLegs = buildTransferLegs({
      airport: airportLabel,
      hotel: hotelLabel,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      vehicle: carName,
      halfPrice: half,
      currency: converted.currency,
    });

    return {
      id: `fw-car-${quote.id ?? index}`,
      name: `${carName} · car hire`,
      detail: `${airportLabel} ↔ ${hotelLabel} · ${place.name}`,
      price: converted.price,
      features,
      provider: "live",
      source: "live" as const,
      rateKey: quote.id || quote.deeplink,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [
        seats ? `${seats} seats` : "",
        bags != null ? `${bags} bag${bags === 1 ? "" : "s"}` : "",
        quote.pickupType ? `Pickup: ${quote.pickupType}` : "",
        `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ].filter(Boolean),
      category: "car-hire" as const,
      location: place.name,
      address: place.name,
      image,
      imageFit: "contain" as const,
      supplier: quote.supplier || quote.providerName,
      cancellation: freeCancel ? "Free cancellation" : "See supplier terms",
      transferLegs,
      description: `${carName} from ${quote.providerName || quote.supplier || "partner"} near ${place.name}.`,
      facts: [
        { label: "Vehicle", value: carName },
        seats ? { label: "Seats", value: String(seats) } : null,
        bags != null ? { label: "Bags", value: String(bags) } : null,
        transmission ? { label: "Transmission", value: transmission } : null,
        quote.fuelPolicy ? { label: "Fuel", value: quote.fuelPolicy.replace(/_/g, " ") } : null,
        quote.providerName ? { label: "Provider", value: quote.providerName } : null,
        quote.providerRating
          ? { label: "Provider rating", value: `${Number(quote.providerRating).toFixed(1)}/5` }
          : null,
        { label: "Route", value: `${airportLabel} ↔ ${hotelLabel}` },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    };
  });

  if (options[0]) options[0].tag = "Lowest price";
  if (options[1]) options[1].tag = "Great value";

  return { ok: true, options, cached: result.cached };
}
