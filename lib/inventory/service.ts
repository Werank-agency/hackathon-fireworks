import "server-only";

import { gatewayConfigured } from "@/lib/gateway/client";
import { searchFlights, resolveOriginAirport } from "@/lib/gateway/flights";
import { searchHotels } from "@/lib/gateway/hotels";
import { searchCarHire } from "@/lib/gateway/cars";
import { searchActivities } from "@/lib/gateway/activities";
import { geocodeCity } from "@/lib/inventory/geocode";
import { airportForCity } from "@/lib/airports-dataset";
import { cityAirportCode } from "@/lib/airports";
import type {
  HomeLocation,
  JourneyOption,
  JourneyPart,
  LiveInventory,
} from "@/lib/journey-types";
import type { FlightLeg } from "@/lib/journey-types";

export type LiveInventoryParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults?: number;
  children?: number;
  /** Explicit child ages 0–17 for gateway party pricing. */
  childAges?: number[];
  /** Keep eSIM / Wi-Fi products when the traveller asked for connectivity. */
  allowConnectivity?: boolean;
  /** Free-text origin (city / area) for flights + home pickup context. */
  origin?: string;
  /** Traveller's home pickup point for home ↔ airport context. */
  homeLocation?: HomeLocation;
  /**
   * Whole-trip budget in USD. Used as a server-side budget filter and a
   * cheapest-first shortlist cap after fetch.
   */
  budget?: number;
};

/** Picks the default flight option (cheapest live fare, else first) for transfer timing. */
function defaultFlightOption(flights: JourneyOption[] | null | undefined): JourneyOption | undefined {
  if (!flights?.length) return undefined;
  return [...flights].sort((a, b) => a.price - b.price)[0];
}

/** Picks the default stay option (mid-priced live stay, else first) for car routing. */
function defaultStayOption(stays: JourneyOption[] | null | undefined): JourneyOption | undefined {
  if (!stays?.length) return undefined;
  const sorted = [...stays].sort((a, b) => a.price - b.price);
  return sorted[Math.min(1, sorted.length - 1)];
}

/** Flight leg timestamps for car pickup / drop-off timing. */
function flightTimings(flight: JourneyOption | undefined): {
  outboundArriveAt?: string;
  returnDepartAt?: string;
} {
  const legs = flight?.flightLegs ?? [];
  const outbound: FlightLeg | undefined = legs.find((l) => l.direction === "outbound");
  const inbound: FlightLeg | undefined = legs.find((l) => l.direction === "return");
  const lastOut = outbound?.segments?.[outbound.segments.length - 1];
  const firstBack = inbound?.segments?.[0];
  return {
    outboundArriveAt: lastOut?.arriveAt,
    returnDepartAt: firstBack?.departAt,
  };
}

function toPickupAt(iso: string | undefined, fallbackDate: string, hour: number): string {
  if (iso && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) {
    return iso.slice(0, 16);
  }
  const day = fallbackDate.slice(0, 10);
  return `${day}T${String(hour).padStart(2, "0")}:00`;
}

/** Resolves home coordinates: explicit pin → geocode → city airport. */
export async function resolveHomeLocation(
  origin: string,
  home?: HomeLocation | null,
): Promise<{ label: string; address?: string; coords?: { lat: number; lng: number } }> {
  if (home?.lat && home?.lng) {
    return {
      label: home.label || origin,
      address: home.address,
      coords: { lat: home.lat, lng: home.lng },
    };
  }
  const label = home?.label?.trim() || origin.trim() || "London";
  const query = home?.address?.trim() || label;
  const geo = await geocodeCity(query);
  if (geo?.coords) {
    return { label, address: home?.address || label, coords: geo.coords };
  }
  const airport = airportForCity(label.split(",")[0]?.trim() || label);
  if (airport) {
    return {
      label,
      address: home?.address || label,
      coords: { lat: airport.lat, lng: airport.lng },
    };
  }
  return { label, address: home?.address || label };
}

/**
 * Whole-trip budget is the ceiling for live searches. The option board then
 * hides anything that no longer fits after the current picks.
 */
export function budgetCaps(budget: number | undefined) {
  if (!budget || budget <= 0) {
    return { flights: undefined, stays: undefined, experiences: undefined, transports: undefined };
  }
  return {
    flights: budget,
    stays: budget,
    experiences: budget,
    transports: budget,
  };
}

type SuiteFailure = { ok: false; reason: string; message: string };

function failureOf<T extends { ok: boolean }>(
  settled: PromiseSettledResult<T>,
  fallbackMessage: string,
): SuiteFailure {
  if (settled.status === "fulfilled" && !settled.value.ok) {
    const value = settled.value as { reason?: string; message?: string };
    return {
      ok: false,
      reason: value.reason ?? "no_results",
      message: value.message ?? fallbackMessage,
    };
  }
  return { ok: false, reason: "network", message: fallbackMessage };
}

function failureNote(label: string, reason: string, message: string): string {
  if (reason === "unauthorized" || reason === "misconfigured") {
    return `${label}: live inventory auth failed — showing illustrative options.`;
  }
  if (reason === "rate_limited") {
    return `${label}: gateway rate limit busy — showing illustrative options.`;
  }
  if (reason === "forbidden") {
    return `${label}: not allowed on this gateway key — showing illustrative options.`;
  }
  return `${label}: ${message || "live inventory unavailable"} — showing illustrative options.`;
}

function destinationAirportCode(city: string): string {
  return cityAirportCode(city) || airportForCity(city)?.iata || city.slice(0, 3).toUpperCase();
}

/**
 * Fetches live flights, stays, car hire and activities.
 * Each suite falls back independently: a failed suite returns null and a note.
 */
export async function fetchLiveInventory(
  params: LiveInventoryParams,
): Promise<LiveInventory> {
  const adults = Math.max(1, params.adults ?? 2);
  const children = Math.max(0, params.childAges?.length ?? params.children ?? 0);
  const childAges = params.childAges;
  const failures: string[] = [];
  const caps = budgetCaps(params.budget);

  if (!gatewayConfigured()) {
    return {
      flights: null,
      stays: null,
      experiences: null,
      transports: null,
      carHire: null,
      failures: ["Live inventory is not configured — showing illustrative options."],
      fetchedAt: new Date().toISOString(),
    };
  }

  const [flightsResult, hotelsResult, activitiesResult] = await Promise.allSettled([
    searchFlights({
      origin: params.origin || "London",
      city: params.city,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: params.nights,
      adults,
      children,
      childAges,
      maxBudgetUsd: caps.flights,
      limit: 16,
    }),
    searchHotels({
      city: params.city,
      country: params.country,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: params.nights,
      adults,
      children,
      childAges,
      maxBudgetUsd: caps.stays,
      limit: 15,
    }),
    searchActivities({
      city: params.city,
      country: params.country,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      adults,
      children,
      maxBudgetUsd: caps.experiences,
      limit: 24,
      allowConnectivity: params.allowConnectivity,
    }),
  ]);

  let flights: JourneyOption[] | null = null;
  if (flightsResult.status === "fulfilled" && flightsResult.value.ok) {
    flights = flightsResult.value.options;
  } else {
    const failure = failureOf(flightsResult, "Flights search failed.");
    failures.push(failureNote("Flights", failure.reason, failure.message));
  }

  let stays: JourneyOption[] | null = null;
  if (hotelsResult.status === "fulfilled" && hotelsResult.value.ok) {
    stays = hotelsResult.value.options;
  } else {
    const failure = failureOf(hotelsResult, "Hotels search failed.");
    failures.push(failureNote("Stays", failure.reason, failure.message));
  }

  let experiences: JourneyOption[] | null = null;
  if (activitiesResult.status === "fulfilled" && activitiesResult.value.ok) {
    experiences = activitiesResult.value.options;
  } else {
    const failure = failureOf(activitiesResult, "Experiences search failed.");
    failures.push(failureNote("Experiences", failure.reason, failure.message));
  }

  // Car hire runs after flights + stays so pickup can use arrival airport + hotel label.
  const selectedStay = defaultStayOption(stays);
  const selectedFlight = defaultFlightOption(flights);
  const destAirport = destinationAirportCode(params.city);
  const timings = flightTimings(selectedFlight);
  const pickupAt = toPickupAt(timings.outboundArriveAt, params.checkIn, 14);
  const dropoffAt = toPickupAt(timings.returnDepartAt, params.checkOut, 10);

  const carHireResult = await searchCarHire({
    city: params.city,
    country: params.country,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults,
    pickupQuery: `${params.city} airport`,
    pickupAt,
    dropoffAt,
    maxBudgetUsd: caps.transports,
    limit: 15,
    hotelLabel: selectedStay?.name || params.city,
    destinationAirport: destAirport,
  }).then(
    (value) => ({ status: "fulfilled" as const, value }),
    (reason) => ({ status: "rejected" as const, reason }),
  );

  let carHire: JourneyOption[] | null = null;
  if (carHireResult.status === "fulfilled" && carHireResult.value.ok) {
    carHire = carHireResult.value.options;
  } else {
    const failure = failureOf(carHireResult, "Car hire search failed.");
    failures.push(failureNote("Car hire", failure.reason, failure.message));
  }

  // No dedicated transfers API on the gateway — car hire is the live transport suite.
  // Journey engine merges `transports` + `carHire`; keep transports null here.
  return {
    flights,
    stays,
    experiences,
    transports: null,
    carHire,
    failures,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Refreshes destination car hire after the selected stay or flight changes.
 */
export async function refreshPlanTransfers(plan: {
  origin: string;
  country: string;
  city: string;
  checkIn?: string;
  checkOut?: string;
  preferences?: { homeLocation?: HomeLocation; adults?: number };
  parts: JourneyPart[];
  selections: { flight: string; stay: string };
  budget?: number;
}): Promise<{ options: JourneyOption[] | null; note?: string; failure?: string }> {
  if (!gatewayConfigured()) return { options: null };

  const flightPart = plan.parts.find((p) => p.key === "flight");
  const stayPart = plan.parts.find((p) => p.key === "stay");
  const selectedFlight =
    flightPart?.options.find((o) => o.id === plan.selections.flight) ??
    defaultFlightOption(flightPart?.options);
  const selectedStay =
    stayPart?.options.find((o) => o.id === plan.selections.stay) ??
    defaultStayOption(stayPart?.options);
  if (!selectedStay) return { options: null };

  const checkIn = plan.checkIn;
  const checkOut = plan.checkOut;
  if (!checkIn || !checkOut) return { options: null };

  const destAirport = destinationAirportCode(plan.city);
  const timings = flightTimings(selectedFlight);
  const pickupAt = toPickupAt(timings.outboundArriveAt, checkIn, 14);
  const dropoffAt = toPickupAt(timings.returnDepartAt, checkOut, 10);

  const result = await searchCarHire({
    city: plan.city,
    country: plan.country,
    checkIn,
    checkOut,
    adults: Math.max(1, plan.preferences?.adults ?? 2),
    pickupQuery: `${plan.city} airport`,
    pickupAt,
    dropoffAt,
    maxBudgetUsd: plan.budget,
    limit: 15,
    hotelLabel: selectedStay.name,
    destinationAirport: destAirport,
  });

  if (!result.ok) return { options: null, failure: result.message };
  return {
    options: result.options,
    note: `Car hire refreshed for ${selectedStay.name} near ${destAirport}.`,
  };
}

/**
 * Reloads stays and car hire for a new whole-trip budget.
 * Flights and experiences are left null so the caller can keep those catalogs.
 */
export async function refreshForBudget(plan: {
  country: string;
  city: string;
  nights: number;
  checkIn?: string;
  checkOut?: string;
  preferences?: { adults?: number; children?: number };
  parts: JourneyPart[];
  selections: { flight: string; stay: string };
}, budget: number): Promise<LiveInventory> {
  const failures: string[] = [];
  const checkIn = plan.checkIn ?? "";
  const checkOut = plan.checkOut ?? "";
  const adults = Math.max(1, plan.preferences?.adults ?? 2);
  const children = Math.max(0, plan.preferences?.children ?? 0);

  if (!gatewayConfigured() || !checkIn || !checkOut) {
    return {
      flights: null,
      stays: null,
      experiences: null,
      transports: null,
      carHire: null,
      failures: ["Live inventory is not configured — stay and transportation lists were not refreshed."],
      fetchedAt: new Date().toISOString(),
    };
  }

  const hotelsResult = await searchHotels({
    city: plan.city,
    country: plan.country,
    checkIn,
    checkOut,
    nights: plan.nights,
    adults,
    children,
    maxBudgetUsd: budget,
    limit: 15,
    spread: true,
  }).then(
    (value) => ({ status: "fulfilled" as const, value }),
    (reason) => ({ status: "rejected" as const, reason }),
  );

  let stays: JourneyOption[] | null = null;
  if (hotelsResult.status === "fulfilled" && hotelsResult.value.ok) {
    stays = hotelsResult.value.options;
  } else {
    const failure = failureOf(hotelsResult, "Hotels search failed.");
    failures.push(failureNote("Stays", failure.reason, failure.message));
  }

  const flightPart = plan.parts.find((p) => p.key === "flight");
  const stayPart = plan.parts.find((p) => p.key === "stay");
  const selectedFlight =
    flightPart?.options.find((o) => o.id === plan.selections.flight) ??
    defaultFlightOption(flightPart?.options);
  const selectedStay =
    (stays && defaultStayOption(stays)) ||
    stayPart?.options.find((o) => o.id === plan.selections.stay) ||
    defaultStayOption(stayPart?.options);
  const destAirport = destinationAirportCode(plan.city);
  const timings = flightTimings(selectedFlight);
  const pickupAt = toPickupAt(timings.outboundArriveAt, checkIn, 14);
  const dropoffAt = toPickupAt(timings.returnDepartAt, checkOut, 10);

  const carHireResult = await searchCarHire({
    city: plan.city,
    country: plan.country,
    checkIn,
    checkOut,
    adults,
    pickupQuery: `${plan.city} airport`,
    pickupAt,
    dropoffAt,
    maxBudgetUsd: budget,
    limit: 15,
    spread: true,
    hotelLabel: selectedStay?.name || plan.city,
    destinationAirport: destAirport,
  }).then(
    (value) => ({ status: "fulfilled" as const, value }),
    (reason) => ({ status: "rejected" as const, reason }),
  );

  let carHire: JourneyOption[] | null = null;
  if (carHireResult.status === "fulfilled" && carHireResult.value.ok) {
    carHire = carHireResult.value.options;
  } else {
    const failure = failureOf(carHireResult, "Car hire search failed.");
    failures.push(failureNote("Car hire", failure.reason, failure.message));
  }

  return {
    flights: null,
    stays,
    experiences: null,
    transports: null,
    carHire,
    failures,
    fetchedAt: new Date().toISOString(),
  };
}

export function getQuotaState(bucket = "gateway") {
  void bucket;
  return {
    used: 0,
    limit: Number.POSITIVE_INFINITY,
    remaining: Number.POSITIVE_INFINITY,
    resetAt: null as string | null,
  };
}

export { resolveOriginAirport, gatewayConfigured };
