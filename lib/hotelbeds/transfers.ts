import "server-only";

import { hotelbedsFetch } from "@/lib/hotelbeds/client";
import { convertToUsd, formatOriginalAmount } from "@/lib/hotelbeds/currency";
import { resolveDestinationCodes, gpsCode } from "@/lib/hotelbeds/codes";
import { stripHtml } from "@/lib/hotelbeds/text";
import type { JourneyOption } from "@/lib/journey-types";

type TransferService = {
  serviceId?: string | number;
  direction?: string;
  transferType?: string;
  vehicle?: { code?: string; name?: string };
  category?: { code?: string; name?: string };
  minPaxCapacity?: number;
  maxPaxCapacity?: number;
  price?: { totalAmount?: string | number; currencyId?: string };
  rateKey?: string;
  cancellationPolicies?: Array<{ amount?: string | number }>;
  provider?: { name?: string };
  content?: {
    name?: string;
    description?: string;
    vehicle?: { name?: string };
    category?: { name?: string };
    images?: Array<{ url?: string; type?: string }>;
    transferDetailInfo?: Array<{ id?: string; name?: string; value?: string }>;
  };
};

type TransfersResponse = {
  services?: TransferService[];
};

export type TransferSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean; note?: string }
  | { ok: false; reason: string; message: string };

export type TransferSearchParams = {
  city: string;
  country?: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  infants?: number;
  /** ATLAS hotel code for the city side of the route. */
  hotelCode?: string;
  hotelName?: string;
};

function num(value: string | number | undefined): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}

function detailValue(service: TransferService, id: string): string | null {
  const info = service.content?.transferDetailInfo ?? [];
  const item = info.find((entry) => (entry.id ?? "").toUpperCase() === id.toUpperCase());
  const value = (item?.value ?? "").trim();
  return value || null;
}

function journeyMinutes(service: TransferService): number | null {
  const value = num(detailValue(service, "TRFTIME") ?? undefined);
  return value > 0 ? Math.round(value) : null;
}

function transferImages(service: TransferService): string[] {
  const images = service.content?.images ?? [];
  const preferred = ["EXTRALARGE", "LARGE", "MEDIUM", "SMALL"];
  const urls: string[] = [];
  for (const size of preferred) {
    const match = images.find((img) => (img.type ?? "").toUpperCase() === size && img.url);
    if (match?.url && !urls.includes(match.url)) urls.push(match.url);
  }
  for (const img of images) {
    if (img.url && !urls.includes(img.url)) urls.push(img.url);
  }
  return urls.slice(0, 4);
}

function isFreeCancellation(service: TransferService): boolean {
  const policies = service.cancellationPolicies ?? [];
  if (!policies.length) return false;
  return policies.some((p) => num(p.amount) === 0) || num(policies[0]?.amount) <= 0;
}

function transferLabel(service: TransferService): string {
  const type = (service.transferType ?? "").toUpperCase();
  const vehicle = service.content?.vehicle?.name ?? service.vehicle?.name ?? "Vehicle";
  if (type === "PRIVATE") return `Private transfer · ${vehicle}`;
  if (type === "SHARED") return `Shared transfer · ${vehicle}`;
  if (type === "TAXI") return `Taxi transfer · ${vehicle}`;
  return `${type ? type.charAt(0) + type.slice(1).toLowerCase() + " " : ""}transfer · ${vehicle}`;
}

export async function searchTransfers(params: TransferSearchParams): Promise<TransferSearchResult> {
  const codes = await resolveDestinationCodes(params.city, params.country);

  // Build the city side: ATLAS hotel code when known, otherwise GPS coordinates.
  let toType: string;
  let toCode: string;
  if (params.hotelCode) {
    toType = "ATLAS";
    toCode = params.hotelCode;
  } else if (codes.coords) {
    toType = "GPS";
    toCode = gpsCode(codes.coords);
  } else {
    return { ok: false, reason: "no_results", message: `No transfer route mapped for ${params.city}.` };
  }

  if (!codes.airport) {
    return { ok: false, reason: "no_results", message: `No airport code mapped for ${params.city}.` };
  }

  const outbound = `${params.checkIn}T12:00:00`;
  const inbound = `${params.checkOut}T12:00:00`;
  const adults = Math.max(1, params.adults);
  const children = Math.max(0, params.children);
  const infants = Math.max(0, params.infants ?? 0);

  const path = `/transfer-api/1.0/availability/en/from/IATA/${codes.airport}/to/${toType}/${toCode}/${outbound}/${inbound}/${adults}/${children}/${infants}`;

  const result = await hotelbedsFetch<TransfersResponse>(path, {
    cacheKey: `transfers:${params.city.toLowerCase()}:${codes.airport}:${toType}:${toCode}:${params.checkIn}:${params.checkOut}:${adults}:${children}:${infants}`,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const services = (result.data?.services ?? []).filter(
    (service) => service.rateKey && num(service.price?.totalAmount) > 0,
  );
  if (!services.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No Hotelbeds transfers available for ${params.city} on those dates.`,
    };
  }

  // Round-trip availability returns ARRIVAL and DEPARTURE as separate one-way
  // services (each with its own price + rateKey). Pair them by service so the
  // option shows the true round-trip total and keeps both rate keys for booking.
  const pairKey = (service: TransferService) =>
    service.serviceId !== undefined
      ? `id:${service.serviceId}`
      : `k:${service.transferType ?? ""}:${service.vehicle?.code ?? ""}:${service.category?.code ?? ""}`;

  const arrivals = services.filter((s) => (s.direction ?? "ARRIVAL").toUpperCase() === "ARRIVAL");
  const departures = services.filter((s) => (s.direction ?? "").toUpperCase() === "DEPARTURE");
  const departureByKey = new Map<string, TransferService>();
  for (const dep of departures) departureByKey.set(pairKey(dep), dep);

  const paired: Array<{ outbound: TransferService; inbound?: TransferService }> = [];
  const usedDepartures = new Set<string>();
  for (const arrival of arrivals) {
    const key = pairKey(arrival);
    const inbound = departureByKey.get(key);
    if (inbound) usedDepartures.add(key);
    paired.push({ outbound: arrival, inbound });
  }
  // Any departure-only services (rare) still surface as one-way options.
  for (const dep of departures) {
    if (!usedDepartures.has(pairKey(dep))) paired.push({ outbound: dep, inbound: undefined });
  }

  const candidates: JourneyOption[] = paired.map(({ outbound, inbound }, index) => {
    const outboundAmount = num(outbound.price?.totalAmount);
    const inboundAmount = inbound ? num(inbound.price?.totalAmount) : 0;
    const currency = outbound.price?.currencyId ?? inbound?.price?.currencyId ?? "EUR";
    const totalAmount = outboundAmount + inboundAmount;
    const converted = convertToUsd(totalAmount, currency);
    const minutes = journeyMinutes(outbound);
    const category = outbound.content?.category?.name ?? outbound.category?.name ?? "";
    const freeCancel = isFreeCancellation(outbound) && (!inbound || isFreeCancellation(inbound));
    const roundTrip = Boolean(inbound);
    const meta = [
      category,
      minutes ? `${minutes} min` : "",
      `${formatOriginalAmount(converted.originalPrice, converted.currency)} ${roundTrip ? "round trip" : "one way"}`,
    ].filter(Boolean);
    const images = transferImages(outbound);
    const description = stripHtml(outbound.content?.description);
    const luggage = detailValue(outbound, "LUGGAGE");
    const maxPax = detailValue(outbound, "MAXPAX") ?? (outbound.maxPaxCapacity ? String(outbound.maxPaxCapacity) : null);
    const vehicle = outbound.content?.vehicle?.name ?? outbound.vehicle?.name ?? "Vehicle";
    const supplier = outbound.provider?.name ?? undefined;
    const contentName = outbound.content?.name?.trim();

    return {
      id: `hb-transfer-${outbound.serviceId ?? index}`,
      name: transferLabel(outbound),
      detail: roundTrip
        ? `Airport ⇄ ${params.hotelName ?? params.city} · round trip`
        : `Airport → ${params.hotelName ?? params.city} · one way`,
      price: converted.price,
      features: [freeCancel ? "Free cancellation" : "Fixed price", "Meet & greet"].filter(Boolean),
      provider: "hotelbeds" as const,
      source: "live" as const,
      rateKey: outbound.rateKey,
      rateKeys: [outbound.rateKey, inbound?.rateKey].filter((k): k is string => Boolean(k)),
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta,
      category: "transfer" as const,
      location: params.hotelName ?? params.city,
      description: description || undefined,
      images: images.length ? images : undefined,
      image: images[0],
      supplier,
      cancellation: freeCancel ? "Free cancellation" : "Non-refundable",
      facts: [
        contentName ? { label: "Service", value: contentName } : null,
        { label: "Type", value: outbound.transferType === "PRIVATE" ? "Private" : outbound.transferType === "SHARED" ? "Shared" : (outbound.transferType ?? "Transfer") },
        { label: "Vehicle", value: `${vehicle}${category ? ` · ${category}` : ""}` },
        minutes ? { label: "Journey time", value: `${minutes} min` } : null,
        maxPax ? { label: "Capacity", value: `Up to ${maxPax} passengers` } : null,
        luggage ? { label: "Luggage", value: `${luggage} suitcase${luggage === "1" ? "" : "s"}` } : null,
        { label: "Route", value: roundTrip ? `Airport ⇄ ${params.hotelName ?? params.city} (round trip)` : `Airport → ${params.hotelName ?? params.city} (one way)` },
        supplier ? { label: "Supplier", value: supplier } : null,
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    };
  });

  const sorted = [...candidates].sort((a, b) => a.price - b.price);
  // Prefer a mix: cheapest shared, cheapest private, then a distinct vehicle
  // (e.g. minibus) so the three cards do not repeat the same transfer type.
  const picks: JourneyOption[] = [];
  const identity = (option: JourneyOption) => {
    const [type, vehicle] = option.name.split("·");
    return `${type?.trim().toLowerCase() ?? ""}|${vehicle?.trim().toLowerCase() ?? ""}`;
  };
  const add = (candidate: JourneyOption | undefined, requireDistinct: boolean) => {
    if (!candidate || picks.includes(candidate)) return false;
    if (requireDistinct && picks.some((pick) => identity(pick) === identity(candidate))) return false;
    picks.push(candidate);
    return true;
  };
  add(sorted.find((o) => o.name.startsWith("Shared")), false);
  add(sorted.find((o) => o.name.startsWith("Private")), false);
  // Third pick: first option whose type+vehicle is not already shown.
  for (const candidate of sorted) {
    if (picks.length >= 3) break;
    add(candidate, true);
  }
  // Fill any remaining slots if there were not enough distinct vehicles.
  for (const candidate of sorted) {
    if (picks.length >= 3) break;
    add(candidate, false);
  }
  if (picks[0]) picks[0].tag = "Recommended";
  if (picks[1]) picks[1].tag = "Private";
  return { ok: true, options: picks, cached: result.cached };
}

/* ------------------------- Routed airport transfers ------------------------- */

export type AirportTransferParams = {
  /** Traveller's home pickup point (label + street address + coordinates). */
  home: { label: string; address?: string; coords?: { lat: number; lng: number } };
  /** IATA code of the departure airport near home (e.g. LHR). */
  departureAirport: string;
  /** IATA code of the destination airport (e.g. LIS). */
  destinationAirport: string;
  destinationCity: string;
  destinationCountry?: string;
  /** Selected hotel (ATLAS code when live, coordinates + name). */
  hotel?: {
    name?: string;
    address?: string;
    code?: string;
    coords?: { lat: number; lng: number };
  };
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  infants?: number;
  /** Outbound flight departure time (local ISO, e.g. "2027-01-17T08:15:00"). */
  outboundDepartAt?: string;
  /** Outbound flight arrival time at the destination airport. */
  outboundArriveAt?: string;
  /** Return flight departure time from the destination airport. */
  returnDepartAt?: string;
  /** Return flight arrival time at the home airport. */
  returnArriveAt?: string;
};

type LegRole = "home-airport" | "airport-home" | "airport-hotel" | "hotel-airport";

type RouteLeg = {
  service: TransferService;
  role: LegRole;
  dateTime: string;
  route: string;
  from: string;
  to: string;
};

type RouteResult =
  | { ok: true; services: TransferService[]; cached: boolean }
  | { ok: false; reason: string; message: string };

function isoTime(value: string | undefined, fallback: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return value.slice(0, 19);
  return fallback;
}

async function fetchTransferRoute(params: {
  fromType: string;
  fromCode: string;
  toType: string;
  toCode: string;
  outbound: string;
  inbound: string;
  adults: number;
  children: number;
  infants: number;
  cacheKey: string;
}): Promise<RouteResult> {
  const path = `/transfer-api/1.0/availability/en/from/${params.fromType}/${encodeURIComponent(params.fromCode)}/to/${params.toType}/${encodeURIComponent(params.toCode)}/${params.outbound}/${params.inbound}/${params.adults}/${params.children}/${params.infants}`;
  const result = await hotelbedsFetch<TransfersResponse>(path, {
    cacheKey: params.cacheKey,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }
  const services = (result.data?.services ?? []).filter(
    (service) => service.rateKey && num(service.price?.totalAmount) > 0,
  );
  return { ok: true, services, cached: result.cached };
}

function signatureOf(service: TransferService): string {
  return [service.transferType ?? "", service.vehicle?.code ?? "", service.category?.code ?? ""].join("|");
}

function transferTypeLabel(service: TransferService): string {
  const type = (service.transferType ?? "").toUpperCase();
  if (type === "SHARED") return "Shared";
  if (type === "PRIVATE") return "Private";
  if (type === "TAXI") return "Taxi";
  return type ? type.charAt(0) + type.slice(1).toLowerCase() : "Transfer";
}

/**
 * Routed airport transfers: home ↔ departure airport AND destination airport ↔
 * selected hotel (round trip, 4 legs). Packages match the same service tier
 * (e.g. Shared Standard Shuttle / Private Standard Car) across all legs and
 * sum their prices. Falls back to destination-only (airport ↔ hotel) packages
 * when the home route is unavailable.
 */
export async function searchAirportTransfers(
  params: AirportTransferParams,
): Promise<TransferSearchResult> {
  const adults = Math.max(1, params.adults);
  const children = Math.max(0, params.children);
  const infants = Math.max(0, params.infants ?? 0);

  const destinationAirport = params.destinationAirport.toUpperCase();
  const departureAirport = params.departureAirport.toUpperCase();
  if (!destinationAirport) {
    return { ok: false, reason: "no_results", message: `No airport code mapped for ${params.destinationCity}.` };
  }

  // Hotel side of the destination route: ATLAS hotel code when available,
  // otherwise GPS coordinates from the hotel (or city centre as a last resort).
  const hotel = params.hotel;
  let hotelType = "";
  let hotelCode = "";
  if (hotel?.code) {
    hotelType = "ATLAS";
    hotelCode = hotel.code;
  } else if (hotel?.coords) {
    hotelType = "GPS";
    hotelCode = gpsCode(hotel.coords);
  } else {
    const codes = await resolveDestinationCodes(params.destinationCity, params.destinationCountry);
    if (codes.coords) {
      hotelType = "GPS";
      hotelCode = gpsCode(codes.coords);
    }
  }
  if (!hotelType || !hotelCode) {
    return { ok: false, reason: "no_results", message: `No hotel location available for transfers in ${params.destinationCity}.` };
  }

  const hotelName = hotel?.name?.trim() || params.destinationCity;
  const hotelAddress = hotel?.address?.trim() || hotelName;
  const homeLabel = params.home.label?.trim() || "Home";
  const homeAddress = params.home.address?.trim() || homeLabel;

  const outboundFlightDepart = isoTime(params.outboundDepartAt, `${params.checkIn}T12:00:00`);
  const outboundFlightArrive = isoTime(params.outboundArriveAt, `${params.checkIn}T14:00:00`);
  const returnFlightDepart = isoTime(params.returnDepartAt, `${params.checkOut}T12:00:00`);
  const returnFlightArrive = isoTime(params.returnArriveAt, `${params.checkOut}T14:00:00`);

  // 1) Destination route: airport ↔ hotel. Outbound time is the flight arrival,
  //    inbound time is the return flight departure (Hotelbeds computes pickup).
  const hotelRoutePromise = fetchTransferRoute({
    fromType: "IATA",
    fromCode: destinationAirport,
    toType: hotelType,
    toCode: hotelCode,
    outbound: outboundFlightArrive,
    inbound: returnFlightDepart,
    adults,
    children,
    infants,
    cacheKey: `airport-transfers:dest:${destinationAirport}:${hotelType}:${hotelCode}:${outboundFlightArrive}:${returnFlightDepart}:${adults}:${children}:${infants}`,
  });

  // 2) Home route: GPS home ↔ departure airport. Outbound time is the flight
  //    departure (pickup time is calculated from it), inbound is the return
  //    flight arrival at home.
  const homeCoords = params.home.coords;
  const homeRoutePromise: Promise<RouteResult> = homeCoords && departureAirport
    ? fetchTransferRoute({
        fromType: "GPS",
        fromCode: gpsCode(homeCoords),
        toType: "IATA",
        toCode: departureAirport,
        outbound: outboundFlightDepart,
        inbound: returnFlightArrive,
        adults,
        children,
        infants,
        cacheKey: `airport-transfers:home:${gpsCode(homeCoords)}:${departureAirport}:${outboundFlightDepart}:${returnFlightArrive}:${adults}:${children}:${infants}`,
      })
    : Promise.resolve<RouteResult>({
        ok: false,
        reason: "no_results",
        message: "Home coordinates are not set.",
      });

  const [hotelRoute, homeRoute] = await Promise.all([hotelRoutePromise, homeRoutePromise]);

  if ((!hotelRoute.ok || !hotelRoute.services.length) && (!homeRoute.ok || !homeRoute.services.length)) {
    return {
      ok: false,
      reason: hotelRoute.ok ? "no_results" : hotelRoute.reason,
      message: hotelRoute.ok
        ? `No Hotelbeds transfers available for ${params.destinationCity} on those dates.`
        : hotelRoute.message,
    };
  }

  // Build per-role maps keyed by service signature.
  const hotelLegs = new Map<string, { outbound?: RouteLeg; inbound?: RouteLeg }>();
  if (hotelRoute.ok) {
    const airportToHotel = hotelRoute.services.filter(
      (s) => (s.direction ?? "ARRIVAL").toUpperCase() === "ARRIVAL",
    );
    const hotelToAirport = hotelRoute.services.filter(
      (s) => (s.direction ?? "").toUpperCase() === "DEPARTURE",
    );
    for (const service of airportToHotel) {
      const sig = signatureOf(service);
      const entry = hotelLegs.get(sig) ?? {};
      const current = entry.outbound?.service;
      if (!current || num(service.price?.totalAmount) < num(current.price?.totalAmount)) {
        entry.outbound = {
          service,
          role: "airport-hotel",
          dateTime: outboundFlightArrive,
          route: `${destinationAirport} → ${hotelName}`,
          from: `${destinationAirport} arrivals`,
          to: hotelName,
        };
      }
      hotelLegs.set(sig, entry);
    }
    for (const service of hotelToAirport) {
      const sig = signatureOf(service);
      const entry = hotelLegs.get(sig) ?? {};
      const current = entry.inbound?.service;
      if (!current || num(service.price?.totalAmount) < num(current.price?.totalAmount)) {
        entry.inbound = {
          service,
          role: "hotel-airport",
          dateTime: returnFlightDepart,
          route: `${hotelName} → ${destinationAirport}`,
          from: hotelAddress,
          to: `${destinationAirport} departures`,
        };
      }
      hotelLegs.set(sig, entry);
    }
  }

  const homeLegs = new Map<string, { outbound?: RouteLeg; inbound?: RouteLeg }>();
  if (homeRoute.ok) {
    const homeToAirport = homeRoute.services.filter(
      (s) => (s.direction ?? "DEPARTURE").toUpperCase() === "DEPARTURE",
    );
    const airportToHome = homeRoute.services.filter(
      (s) => (s.direction ?? "").toUpperCase() === "ARRIVAL",
    );
    for (const service of homeToAirport) {
      const sig = signatureOf(service);
      const entry = homeLegs.get(sig) ?? {};
      const current = entry.outbound?.service;
      if (!current || num(service.price?.totalAmount) < num(current.price?.totalAmount)) {
        entry.outbound = {
          service,
          role: "home-airport",
          dateTime: outboundFlightDepart,
          route: `${homeLabel} → ${departureAirport}`,
          from: homeAddress,
          to: `${departureAirport} departures`,
        };
      }
      homeLegs.set(sig, entry);
    }
    for (const service of airportToHome) {
      const sig = signatureOf(service);
      const entry = homeLegs.get(sig) ?? {};
      const current = entry.inbound?.service;
      if (!current || num(service.price?.totalAmount) < num(current.price?.totalAmount)) {
        entry.inbound = {
          service,
          role: "airport-home",
          dateTime: returnFlightArrive,
          route: `${departureAirport} → ${homeLabel}`,
          from: `${departureAirport} arrivals`,
          to: homeAddress,
        };
      }
      homeLegs.set(sig, entry);
    }
  }

  type Package = {
    signature: string;
    legs: RouteLeg[];
    totalAmount: number;
    currency: string;
  };

  const packages: Package[] = [];
  const seenSignatures = new Set<string>();
  const buildPackage = (signature: string, includeHome: boolean): Package | null => {
    const hotelEntry = hotelLegs.get(signature);
    if (!hotelEntry?.outbound || !hotelEntry.inbound) return null;
    const legs: RouteLeg[] = [];
    if (includeHome) {
      const homeEntry = homeLegs.get(signature);
      if (!homeEntry?.outbound || !homeEntry.inbound) return null;
      legs.push(homeEntry.outbound);
      legs.push(hotelEntry.outbound);
      legs.push(hotelEntry.inbound);
      legs.push(homeEntry.inbound);
    } else {
      legs.push(hotelEntry.outbound);
      legs.push(hotelEntry.inbound);
    }
    const currency = legs[0].service.price?.currencyId ?? "EUR";
    const totalAmount = legs.reduce((sum, leg) => sum + num(leg.service.price?.totalAmount), 0);
    if (totalAmount <= 0) return null;
    return { signature, legs, totalAmount, currency };
  };

  // Prefer complete 4-leg packages (home + hotel); fall back to 2-leg
  // destination packages only when the home route has no matching services.
  const allSignatures = new Set<string>([...hotelLegs.keys(), ...homeLegs.keys()]);
  for (const signature of allSignatures) {
    const full = buildPackage(signature, true);
    if (full) {
      packages.push(full);
      seenSignatures.add(signature);
    }
  }
  if (!packages.length) {
    for (const signature of hotelLegs.keys()) {
      const destOnly = buildPackage(signature, false);
      if (destOnly) packages.push(destOnly);
    }
  }
  if (!packages.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No Hotelbeds transfers available for ${params.destinationCity} on those dates.`,
    };
  }

  const hasHomeLegs = packages[0].legs.length === 4;
  const toUsd = (amount: number, currency: string) => convertToUsd(amount, currency);

  const candidates: JourneyOption[] = packages.map((pkg, index) => {
    const primary = pkg.legs[0];
    const hotelLeg = pkg.legs.find((l) => l.role === "airport-hotel") ?? pkg.legs[0];
    const service = primary.service;
    const serviceName = hotelLeg.service.content?.name?.trim() || transferLabel(service);
    const vehicle = service.content?.vehicle?.name ?? service.vehicle?.name ?? "Vehicle";
    const category = service.content?.category?.name ?? service.category?.name ?? "";
    const minutes = journeyMinutes(hotelLeg.service);
    const freeCancel = pkg.legs.every((l) => isFreeCancellation(l.service));
    const converted = toUsd(pkg.totalAmount, pkg.currency);
    const maxPax =
      detailValue(hotelLeg.service, "MAXPAX") ??
      (service.maxPaxCapacity ? String(service.maxPaxCapacity) : null);
    const luggage = detailValue(hotelLeg.service, "LUGGAGE");
    const supplier = service.provider?.name ?? undefined;
    const images = transferImages(service);
    const description = stripHtml(service.content?.description);
    const typeLabel = transferTypeLabel(service);

    const legs = pkg.legs.map((leg) => {
      const legConverted = toUsd(num(leg.service.price?.totalAmount), leg.service.price?.currencyId ?? pkg.currency);
      return {
        direction: (leg.role === "home-airport" || leg.role === "airport-hotel"
          ? "outbound"
          : "return") as "outbound" | "return",
        route: leg.route,
        from: leg.from,
        to: leg.to,
        dateTime: leg.dateTime,
        service: leg.service.content?.name?.trim() || transferLabel(leg.service),
        vehicle: leg.service.content?.vehicle?.name ?? leg.service.vehicle?.name ?? vehicle,
        price: legConverted.price,
        currency: legConverted.currency,
        rateKey: leg.service.rateKey,
      };
    });

    const routeSummary = hasHomeLegs
      ? `Home ↔ ${departureAirport} + ${destinationAirport} ↔ ${hotelName}`
      : `${destinationAirport} ↔ ${hotelName}`;

    return {
      id: `hb-transfer-${pkg.signature.replace(/\|/g, "-").toLowerCase()}-${service.serviceId ?? index}`,
      name: `${serviceName} · round trip`,
      detail: `${routeSummary} · ${pkg.legs.length} legs`,
      price: converted.price,
      features: [freeCancel ? "Free cancellation" : "Fixed price", "Meet & greet", hasHomeLegs ? "Home pickup" : "Airport pickup"].filter(Boolean),
      provider: "hotelbeds" as const,
      source: "live" as const,
      rateKey: pkg.legs[0].service.rateKey,
      rateKeys: pkg.legs.map((l) => l.service.rateKey).filter((k): k is string => Boolean(k)),
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [
        typeLabel,
        `${pkg.legs.length} legs`,
        minutes ? `${minutes} min` : "",
        `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ].filter(Boolean),
      category: "transfer" as const,
      location: hotelName,
      description: description || undefined,
      images: images.length ? images : undefined,
      image: images[0],
      supplier,
      cancellation: freeCancel ? "Free cancellation" : "Non-refundable",
      transferLegs: legs,
      facts: [
        { label: "Service", value: serviceName },
        { label: "Type", value: `${typeLabel}${category ? ` · ${category}` : ""}` },
        { label: "Vehicle", value: vehicle },
        minutes ? { label: "Journey time", value: `${minutes} min` } : null,
        maxPax ? { label: "Capacity", value: `Up to ${maxPax} passengers` } : null,
        luggage ? { label: "Luggage", value: `${luggage} suitcase${luggage === "1" ? "" : "s"}` } : null,
        { label: "Route", value: `${routeSummary} (round trip)` },
        supplier ? { label: "Supplier", value: supplier } : null,
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    };
  });

  const sorted = [...candidates].sort((a, b) => a.price - b.price);
  const picks: JourneyOption[] = [];
  const add = (candidate: JourneyOption | undefined) => {
    if (candidate && !picks.includes(candidate)) picks.push(candidate);
  };

  // Prefer a mix: cheapest shared, cheapest private car, then a distinct
  // vehicle (SUV/minibus) so the cards do not repeat the same service.
  const shared = sorted.find((o) => /^Shared /i.test(o.name));
  const privateCar = sorted.find(
    (o) => /^Private /i.test(o.name) && !/SUV|Minibus|Van|Bus/i.test(o.name),
  );
  add(shared);
  add(privateCar);
  const usedVehicles = new Set(
    picks.map((p) => p.name.replace(/ · round trip$/i, "").toLowerCase()),
  );
  for (const candidate of sorted) {
    if (picks.length >= 3) break;
    const key = candidate.name.replace(/ · round trip$/i, "").toLowerCase();
    if (!usedVehicles.has(key)) {
      picks.push(candidate);
      usedVehicles.add(key);
    }
  }
  for (const candidate of sorted) {
    if (picks.length >= 3) break;
    add(candidate);
  }
  if (picks[0]) picks[0].tag = "Recommended";
  if (picks[1]) picks[1].tag = "Private";
  if (picks[2]) picks[2].tag = "More space";

  return {
    ok: true,
    options: picks,
    cached: hotelRoute.ok ? hotelRoute.cached : false,
    note: hasHomeLegs
      ? undefined
      : `Home-to-airport transfers were unavailable — showing ${destinationAirport} ↔ ${hotelName} transfers only.`,
  };
}
