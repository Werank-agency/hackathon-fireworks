import "server-only";

import { hotelbedsFetch, isSuiteDisabled } from "@/lib/hotelbeds/client";
import { cacheGet, cacheSet } from "@/lib/hotelbeds/cache";
import { convertToUsd, formatOriginalAmount } from "@/lib/hotelbeds/currency";
import { resolveDestinationCodes, sourceMarket } from "@/lib/hotelbeds/codes";
import type { JourneyOption } from "@/lib/journey-types";

type LocationEntry = {
  code?: string;
  name?: string;
  officeCode?: string;
  zoneCode?: string;
  destinationCode?: string;
  countryCode?: string;
  type?: string;
};

type CarOffer = {
  rateKey?: string;
  price?: { amount?: string | number; currency?: string } | string | number;
  totalPrice?: string | number;
  totalAmount?: string | number;
  currency?: string;
  car?: { name?: string; category?: string; code?: string };
  vehicle?: { name?: string; category?: string; code?: string };
  supplier?: { name?: string } | string;
  supplierName?: string;
  name?: string;
  category?: string;
  doors?: number;
  seats?: number;
  passengers?: number;
  automatic?: boolean;
};

type CarAvailabilityResponse = {
  cars?: CarOffer[];
  offers?: CarOffer[];
  vehicles?: CarOffer[];
  results?: CarOffer[];
  data?: CarOffer[];
};

export type CarHireSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

export type CarHireSearchParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  adults: number;
};

function num(value: string | number | undefined): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["items", "list", "content", "destinations", "zones", "offices", "countries"]) {
      if (Array.isArray(record[key])) return record[key] as T[];
    }
    return [value as T];
  }
  return [];
}

/** Country name -> ISO alpha-2 for the Car Hire content lookups. */
const COUNTRY_ISO: Record<string, string> = {
  Croatia: "HR",
  France: "FR",
  Germany: "DE",
  Greece: "GR",
  Indonesia: "ID",
  Italy: "IT",
  Japan: "JP",
  Mexico: "MX",
  Morocco: "MA",
  Netherlands: "NL",
  Portugal: "PT",
  Spain: "ES",
  Thailand: "TH",
  "United Kingdom": "GB",
  "United States": "US",
};

async function resolveOfficeCode(
  city: string,
  country: string,
  airportCode: string,
): Promise<{ code: string; name: string } | null> {
  const countryCode = COUNTRY_ISO[country] ?? "";
  if (!countryCode || !airportCode) return null;

  const cacheKey = `carhire-office:${countryCode}:${airportCode}`;
  const cached = cacheGet<{ code: string; name: string }>(cacheKey);
  if (cached) return cached.value;

  const destinations = await hotelbedsFetch<unknown>(
    `/carhire-distribution-service/1.0/location/list/destinations/${countryCode}/ENG`,
    { cacheKey: `carhire-destinations:${countryCode}` },
  );
  if (!destinations.ok) return null;
  const destList = asArray<LocationEntry>(destinations.data);
  const destination =
    destList.find((d) => (d.code ?? "").toUpperCase() === airportCode) ??
    destList.find((d) => (d.name ?? "").toLowerCase().includes(city.toLowerCase())) ??
    destList.find((d) => (d.code ?? "").toUpperCase?.() === airportCode);
  if (!destination?.code) return null;

  const zones = await hotelbedsFetch<unknown>(
    `/carhire-distribution-service/1.0/location/list/zones/${destination.code}/ENG`,
    { cacheKey: `carhire-zones:${destination.code}` },
  );
  if (!zones.ok) return null;
  const zoneList = asArray<LocationEntry>(zones.data);
  const zone = zoneList[0];
  if (!zone) return null;
  const zoneCode = zone.officeCode ?? zone.code ?? zone.zoneCode;
  if (!zoneCode) return null;

  const offices = await hotelbedsFetch<unknown>(
    `/carhire-distribution-service/1.0/location/list/offices/${zoneCode}/ENG`,
    { cacheKey: `carhire-offices:${zoneCode}` },
  );
  if (!offices.ok) return null;
  const officeList = asArray<LocationEntry>(offices.data);
  const office =
    officeList.find((o) => (o.name ?? "").toLowerCase().includes("airport")) ?? officeList[0];
  const code = office?.officeCode ?? office?.code;
  if (!code) return null;

  const resolved = { code: String(code), name: office?.name ?? `${city} Airport` };
  cacheSet(cacheKey, resolved, 24 * 60 * 60 * 1000);
  return resolved;
}

function offerPrice(offer: CarOffer): { amount: number; currency: string } {
  let amount = 0;
  let currency = offer.currency ?? "EUR";
  if (typeof offer.price === "object" && offer.price) {
    amount = num(offer.price.amount);
    currency = offer.price.currency ?? currency;
  } else if (typeof offer.price === "number" || typeof offer.price === "string") {
    amount = num(offer.price);
  }
  if (!amount) amount = num(offer.totalPrice);
  if (!amount) amount = num(offer.totalAmount);
  return { amount, currency };
}

function offersOf(data: CarAvailabilityResponse | null | undefined): CarOffer[] {
  if (!data) return [];
  return (
    data.cars ?? data.offers ?? data.vehicles ?? data.results ?? data.data ?? []
  );
}

export async function searchCarHire(params: CarHireSearchParams): Promise<CarHireSearchResult> {
  if (isSuiteDisabled("/carhire-booking-api/availability")) {
    return {
      ok: false,
      reason: "forbidden",
      message: "Car hire is not enabled on this Hotelbeds key.",
    };
  }
  const codes = await resolveDestinationCodes(params.city, params.country);
  if (!codes.airport) {
    return { ok: false, reason: "no_results", message: `No airport code mapped for ${params.city}.` };
  }

  const office = await resolveOfficeCode(params.city, params.country, codes.airport);
  if (!office) {
    if (isSuiteDisabled("/carhire-distribution-service/")) {
      return {
        ok: false,
        reason: "forbidden",
        message: "Car hire is not enabled on this Hotelbeds key.",
      };
    }
    return {
      ok: false,
      reason: "no_results",
      message: `Car hire offices could not be resolved for ${params.city}.`,
    };
  }

  const body = {
    sessionId: `doable-${Date.now()}`,
    language: "ENG",
    sourceMarket: sourceMarket(),
    initDate: `${params.checkIn}T10:00:00`,
    endDate: `${params.checkOut}T10:00:00`,
    departureCode: office.code,
    arrivalCode: office.code,
    destinationCode: codes.airport,
    destinationZone: office.code,
    arrivalZone: office.code,
    typeDepartureCode: "airport",
    typeArrivalCode: "airport",
    pagination: { itemsPerPage: 10, pageNumber: 1 },
    order: { name: "CAR_OFFICE_PRICE_COMPARATOR", value: "ASC" },
  };

  const result = await hotelbedsFetch<CarAvailabilityResponse>("/carhire-booking-api/1.0/availability", {
    method: "POST",
    body,
    headers: { "X-User": "doable-demo" },
    cacheKey: `carhire:${params.city.toLowerCase()}:${office.code}:${params.checkIn}:${params.checkOut}`,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const offers = offersOf(result.data).filter((offer) => offer.rateKey);
  if (!offers.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No Hotelbeds car hire available in ${params.city} for those dates.`,
    };
  }

  const candidates: JourneyOption[] = offers
    .map((offer, index) => {
      const { amount, currency } = offerPrice(offer);
      if (amount <= 0) return null;
      const converted = convertToUsd(amount, currency);
      const carName =
        offer.car?.name ??
        offer.vehicle?.name ??
        offer.name ??
        offer.car?.category ??
        offer.vehicle?.category ??
        "Rental car";
      const category = offer.category ?? offer.car?.category ?? offer.vehicle?.category ?? "";
      const supplier =
        typeof offer.supplier === "string"
          ? offer.supplier
          : (offer.supplier?.name ?? offer.supplierName ?? "");
      const meta = [
        category,
        offer.seats || offer.passengers
          ? `${offer.seats ?? offer.passengers} seats`
          : "",
        offer.automatic === true ? "Automatic" : offer.automatic === false ? "Manual" : "",
        supplier,
        `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ].filter(Boolean);

      const option: JourneyOption = {
        id: `hb-car-${offer.rateKey?.slice(0, 12) ?? index}`,
        name: `Car hire · ${carName}`,
        detail: `${office.name} pickup · ${params.checkIn} → ${params.checkOut}`,
        price: converted.price,
        features: ["Unlimited mileage", "Free cancellation"],
        provider: "hotelbeds",
        source: "live",
        rateKey: offer.rateKey,
        currency: converted.currency,
        originalPrice: converted.originalPrice,
        meta,
        category: "car-hire",
        location: office.name,
      };
      return option;
    })
    .filter((o): o is JourneyOption => Boolean(o));

  if (!candidates.length) {
    return { ok: false, reason: "no_results", message: `No priced car hire offers in ${params.city}.` };
  }

  const sorted = [...candidates].sort((a, b) => a.price - b.price);
  const picks = sorted.slice(0, 3);
  if (picks[0]) picks[0].tag = "Lowest price";
  if (picks[1]) picks[1].tag = "Best value";

  return { ok: true, options: picks, cached: result.cached };
}
