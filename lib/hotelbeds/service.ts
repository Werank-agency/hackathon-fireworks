import "server-only";

import {
  hotelbedsConfigured,
  suiteDisabledReason,
  suiteConfigured,
  suiteForPath,
} from "@/lib/hotelbeds/client";
import { searchHotels } from "@/lib/hotelbeds/hotels";
import { searchActivities } from "@/lib/hotelbeds/activities";
import { searchAirportTransfers, type AirportTransferParams } from "@/lib/hotelbeds/transfers";
import { searchCarHire } from "@/lib/hotelbeds/carhire";
import { searchFlights, resolveOriginAirport } from "@/lib/flights/duffel";
import { resolveDestinationCodes } from "@/lib/hotelbeds/codes";
import { geocodeCity } from "@/lib/hotelbeds/geocode";
import { airportForCity } from "@/lib/airports-dataset";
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
  /** Airport IATA code for the origin, used to derive passengers/source market if needed. */
  origin?: string;
  /** Traveller's home pickup point for home ↔ airport transfers. */
  homeLocation?: HomeLocation;
  /**
   * Whole-trip budget in USD. Used to cap the live searches so options that can
   * never fit (e.g. a €1,300 hotel against a $750 trip) are not fetched or shown.
   */
  budget?: number;
};

/** Picks the default flight option (cheapest live fare, else first) for transfer timing. */
function defaultFlightOption(flights: JourneyOption[] | null | undefined): JourneyOption | undefined {
  if (!flights?.length) return undefined;
  return [...flights].sort((a, b) => a.price - b.price)[0];
}

/** Picks the default stay option (mid-priced live stay, else first) for transfer routing. */
function defaultStayOption(stays: JourneyOption[] | null | undefined): JourneyOption | undefined {
  if (!stays?.length) return undefined;
  const sorted = [...stays].sort((a, b) => a.price - b.price);
  return sorted[Math.min(1, sorted.length - 1)];
}

/** Flight leg timestamps for the transfer timing (outbound depart/arrive, return depart/arrive). */
function flightTimings(flight: JourneyOption | undefined): {
  outboundDepartAt?: string;
  outboundArriveAt?: string;
  returnDepartAt?: string;
  returnArriveAt?: string;
} {
  const legs = flight?.flightLegs ?? [];
  const outbound: FlightLeg | undefined = legs.find((l) => l.direction === "outbound");
  const inbound: FlightLeg | undefined = legs.find((l) => l.direction === "return");
  const first = outbound?.segments?.[0];
  const lastOut = outbound?.segments?.[outbound.segments.length - 1];
  const firstBack = inbound?.segments?.[0];
  const lastBack = inbound?.segments?.[inbound.segments.length - 1];
  return {
    outboundDepartAt: first?.departAt,
    outboundArriveAt: lastOut?.arriveAt,
    returnDepartAt: firstBack?.departAt,
    returnArriveAt: lastBack?.arriveAt,
  };
}

/** Resolves home coordinates for routed transfers: explicit pin → geocode → city airport. */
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
 * Splits a whole-trip budget into per-part caps for the live searches. The
 * shares leave room for flights (illustrative) and the other parts; the
 * engine still re-fits exact combinations afterwards.
 */
export function budgetCaps(budget: number | undefined) {
  if (!budget || budget <= 0) {
    return { flights: undefined, stays: undefined, experiences: undefined, transports: undefined };
  }
  return {
    flights: Math.round(budget * 0.55),
    stays: Math.round(budget * 0.62),
    experiences: Math.round(budget * 0.35),
    transports: Math.round(budget * 0.3),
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
  if (reason === "unauthorized") {
    return `${label}: Hotelbeds rejected the suite key/secret — showing illustrative options.`;
  }
  if (reason === "quota") {
    return `${label}: Hotelbeds daily quota reached — showing illustrative options until it resets.`;
  }
  if (reason === "rate_limited") {
    return `${label}: Hotelbeds rate limit busy — showing illustrative options.`;
  }
  if (reason === "forbidden") {
    return `${label}: not enabled on this Hotelbeds key — showing illustrative options.`;
  }
  return `${label}: ${message || "live inventory unavailable"} — showing illustrative options.`;
}

/**
 * Fetches live stays, experiences, airport transfers and car hire from Hotelbeds.
 * Each suite falls back independently: a failed suite returns null and a note,
 * while the planner keeps illustrative options for that part.
 *
 * Request budget per call (evaluation key allows 50/day):
 *  - hotels + activities (2 parallel calls)
 *  - transfers + car hire (2 parallel calls, car hire may add cached content lookups once)
 */
export async function fetchLiveInventory(
  params: LiveInventoryParams,
): Promise<LiveInventory> {
  const adults = Math.max(1, params.adults ?? 2);
  const children = Math.max(0, params.children ?? 0);
  const failures: string[] = [];
  const caps = budgetCaps(params.budget);

  // Flights come from Duffel (works even when Hotelbeds isn't configured).
  let flights: JourneyOption[] | null = null;
  const flightsPromise = searchFlights({
    origin: params.origin || "London",
    city: params.city,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    nights: params.nights,
    adults,
    children,
    maxBudgetUsd: caps.flights,
    limit: 4,
  })
    .then((result) => {
      if (result.ok) return result.options;
      if (result.reason !== "unauthorized") {
        failures.push(`Flights: ${result.message || "Duffel unavailable"} — showing illustrative options.`);
      }
      return null;
    })
    .catch(() => null);

  if (!hotelbedsConfigured()) {
    flights = await flightsPromise;
    return {
      flights,
      stays: null,
      experiences: null,
      transports: null,
      carHire: null,
      failures: ["Hotelbeds is not configured — showing illustrative options.", ...failures],
      fetchedAt: new Date().toISOString(),
    };
  }

  /** Short-circuits a suite we already know is unusable on the configured credentials. */
  const skipReason = (path: string): { ok: false; reason: string; message: string } | null => {
    const suite = suiteForPath(path);
    if (!suiteConfigured(suite)) {
      return { ok: false, reason: "unauthorized", message: `No ${suite} credentials configured.` };
    }
    const disabled = suiteDisabledReason(path);
    if (disabled) {
      return {
        ok: false,
        reason: disabled,
        message:
          disabled === "unauthorized"
            ? "Suite key/secret rejected by Hotelbeds."
            : "Suite not enabled on this key.",
      };
    }
    return null;
  };

  const activityPath = "/activity-api/3.0/activities/availability";
  const activitiesSkip = skipReason(activityPath);

  const [hotelsResult, activitiesResult] = await Promise.allSettled([
    searchHotels({
      city: params.city,
      country: params.country,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: params.nights,
      adults,
      children,
      maxBudgetUsd: caps.stays,
      limit: 6,
    }),
    activitiesSkip
      ? Promise.resolve(activitiesSkip)
      : searchActivities({
          city: params.city,
          country: params.country,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          adults,
          children,
          maxBudgetUsd: caps.experiences,
          limit: 6,
        }),
  ]);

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

  flights = await flightsPromise;

  // Routed airport transfers need the selected stay (hotel location) and the
  // selected flight (airport times), so they run after flights + stays resolve.
  const transferPath = "/transfer-api/1.0/availability";
  const transfersSkip = skipReason(transferPath);
  const carHirePath = "/carhire-booking-api/1.0/availability";
  const carHireSkip = skipReason(carHirePath);

  const selectedStay = defaultStayOption(stays);
  const selectedFlight = defaultFlightOption(flights);
  const destinationAirport = (await resolveDestinationCodes(params.city, params.country)).airport;
  const departureAirport = resolveOriginAirport(params.origin || "London");
  const home = await resolveHomeLocation(params.origin || "London", params.homeLocation);
  const timings = flightTimings(selectedFlight);

  const transferParams: AirportTransferParams = {
    home,
    departureAirport,
    destinationAirport,
    destinationCity: params.city,
    destinationCountry: params.country,
    hotel: selectedStay
      ? {
          name: selectedStay.name,
          address: selectedStay.address || selectedStay.location,
          code: selectedStay.hotelCode,
          coords: selectedStay.coords,
        }
      : undefined,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults,
    children,
    ...timings,
  };

  const [transfersResult, carHireResult] = await Promise.allSettled([
    transfersSkip
      ? Promise.resolve(transfersSkip)
      : searchAirportTransfers(transferParams),
    carHireSkip
      ? Promise.resolve(carHireSkip)
      : searchCarHire({
          city: params.city,
          country: params.country,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          adults,
        }),
  ]);

  let transports: JourneyOption[] | null = null;
  if (transfersResult.status === "fulfilled" && transfersResult.value.ok) {
    transports = transfersResult.value.options;
    if (transfersResult.value.note) failures.push(transfersResult.value.note);
  } else {
    const failure = failureOf(transfersResult, "Transfers search failed.");
    failures.push(failureNote("Transfers", failure.reason, failure.message));
  }

  let carHire: JourneyOption[] | null = null;
  if (carHireResult.status === "fulfilled" && carHireResult.value.ok) {
    carHire = carHireResult.value.options;
  } else {
    const failure = failureOf(carHireResult, "Car hire search failed.");
    // Car hire failures are expected when the suite is not enabled on the key;
    // keep the note short so it does not dominate the UI.
    failures.push(failureNote("Car hire", failure.reason, failure.message));
  }

  return {
    flights,
    stays,
    experiences,
    transports,
    carHire,
    failures,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Refreshes routed airport transfers for an existing plan after the selected
 * stay or flight changed. Returns null when no hotel/flight context exists.
 */
export async function refreshPlanTransfers(plan: {
  origin: string;
  country: string;
  city: string;
  checkIn?: string;
  checkOut?: string;
  preferences?: { homeLocation?: HomeLocation };
  parts: JourneyPart[];
  selections: { flight: string; stay: string };
}): Promise<{ options: JourneyOption[] | null; note?: string; failure?: string }> {
  if (!hotelbedsConfigured()) return { options: null };
  const transferSkip = skipReasonFor("/transfer-api/1.0/availability");
  if (transferSkip) return { options: null, failure: transferSkip.message };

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

  const destinationAirport = (await resolveDestinationCodes(plan.city, plan.country)).airport;
  const departureAirport = resolveOriginAirport(plan.origin || "London");
  const home = await resolveHomeLocation(plan.origin || "London", plan.preferences?.homeLocation);
  const timings = flightTimings(selectedFlight);

  const result = await searchAirportTransfers({
    home,
    departureAirport,
    destinationAirport,
    destinationCity: plan.city,
    destinationCountry: plan.country,
    hotel: {
      name: selectedStay.name,
      address: selectedStay.address || selectedStay.location,
      code: selectedStay.hotelCode,
      coords: selectedStay.coords,
    },
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    ...timings,
  });
  if (!result.ok) return { options: null, failure: result.message };
  return { options: result.options, note: result.note };
}

function skipReasonFor(path: string): { reason: string; message: string } | null {
  const suite = suiteForPath(path);
  if (!suiteConfigured(suite)) {
    return { reason: "unauthorized", message: `No ${suite} credentials configured.` };
  }
  const disabled = suiteDisabledReason(path);
  if (disabled) {
    return { reason: disabled, message: "Suite not enabled on this key." };
  }
  return null;
}

export { getQuotaState } from "@/lib/hotelbeds/rate-limit";
