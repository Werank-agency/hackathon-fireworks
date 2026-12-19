import "server-only";

import { gatewayGet } from "@/lib/gateway/client";
import { cacheGet, cacheSet, DEFAULT_TTL_MS } from "@/lib/inventory/cache";

export type FlightPlace = {
  entityId?: string;
  cityEntityId?: string;
  name?: string;
  placeId?: string;
  city?: string;
  country?: string;
};

export type CarPlace = {
  entityId?: string;
  name?: string;
  type?: string;
  hierarchy?: string;
  location?: string;
  skyCode?: string;
};

/** Short country tokens that suggest matches to the wrong place (UK → Ukunda). */
const CITY_ALIASES: Record<string, string> = {
  uk: "London",
  "u.k": "London",
  "united kingdom": "London",
  britain: "London",
  "great britain": "London",
  england: "London",
  usa: "New York",
  us: "New York",
  "u.s": "New York",
  "united states": "New York",
  "united states of america": "New York",
  america: "New York",
  uae: "Dubai",
  "united arab emirates": "Dubai",
};

/** Used only when suggest is unavailable, so a country is never sent as an airport. */
const CITY_FALLBACKS: Record<string, string> = {
  ...CITY_ALIASES,
  ukraine: "Kyiv",
  poland: "Warsaw",
  france: "Paris",
  spain: "Madrid",
  italy: "Rome",
  germany: "Berlin",
  portugal: "Lisbon",
  croatia: "Split",
  greece: "Athens",
  indonesia: "Bali",
  japan: "Tokyo",
  mexico: "Mexico City",
  morocco: "Marrakech",
  netherlands: "Amsterdam",
  thailand: "Bangkok",
  austria: "Vienna",
  belgium: "Brussels",
  czechia: "Prague",
  "czech republic": "Prague",
  denmark: "Copenhagen",
  finland: "Helsinki",
  hungary: "Budapest",
  iceland: "Reykjavik",
  ireland: "Dublin",
  norway: "Oslo",
  sweden: "Stockholm",
  switzerland: "Zurich",
  turkey: "Istanbul",
  türkiye: "Istanbul",
  turkiye: "Istanbul",
  "south korea": "Seoul",
  korea: "Seoul",
  singapore: "Singapore",
  vietnam: "Hanoi",
  india: "New Delhi",
  australia: "Sydney",
  brazil: "Rio de Janeiro",
  canada: "Toronto",
  "south africa": "Cape Town",
  egypt: "Cairo",
};

function normalizePlaceQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\./g, "");
}

/** Country hits have no city (Ukraine / UA). Flight search needs the city entity. */
function isCountryPlace(place: FlightPlace): boolean {
  if (place.city?.trim()) return false;
  const name = place.name?.trim().toLowerCase();
  const country = place.country?.trim().toLowerCase();
  if (name && country && name === country) return true;
  return (place.placeId?.trim().length ?? 0) === 2;
}

function pickCityPlace(places: FlightPlace[], query: string): FlightPlace | null {
  const lower = query.toLowerCase();
  const cities = places.filter((place) => !isCountryPlace(place) && (place.city?.trim() || place.name?.trim()));
  const cityEntities = cities.filter((place) => place.entityId && place.entityId === place.cityEntityId);
  const pool = cityEntities.length ? cityEntities : cities;
  return (
    pool.find((place) => place.city?.toLowerCase() === lower || place.name?.toLowerCase() === lower) ??
    pool[0] ??
    null
  );
}

/**
 * Turn ambiguous country tokens into a city query before suggest.
 * "UK" would otherwise match Ukunda. Other countries stay as typed so suggest
 * can skip the country hit and return the main city (Ukraine → Kyiv).
 */
export function flightCityQuery(query: string): string {
  const raw = query.trim();
  if (!raw) return "London";
  return CITY_ALIASES[normalizePlaceQuery(raw)] ?? raw;
}

/** Resolve a city/airport text query to a flight place (city entity, never a country). */
export async function suggestFlightPlace(query: string): Promise<FlightPlace | null> {
  const q = flightCityQuery(query);
  if (!q) return null;
  const cacheKey = `gw:flights:suggest:v2:${q.toLowerCase()}`;
  const hit = cacheGet<FlightPlace | null>(cacheKey);
  if (hit) return hit.value;

  const result = await gatewayGet<FlightPlace[]>("/flights/suggest", {
    query: { q },
    cacheKey: `${cacheKey}:raw`,
    ttlMs: DEFAULT_TTL_MS,
  });
  if (!result.ok || !Array.isArray(result.data) || !result.data.length) {
    cacheSet(cacheKey, null, 30 * 60 * 1000);
    return null;
  }

  const place = pickCityPlace(result.data, q);
  cacheSet(cacheKey, place, place ? DEFAULT_TTL_MS : 30 * 60 * 1000);
  return place;
}

/** City name to pass to flight search. "Ukraine" → Kyiv, "UK" → London. */
export async function resolveFlightCity(query: string): Promise<string> {
  const raw = query.trim();
  if (!raw) return "London";
  const seeded = flightCityQuery(raw);
  const place = await suggestFlightPlace(seeded);
  const city = place?.city?.trim() || (place?.entityId && place.entityId === place.cityEntityId ? place.name?.trim() : "");
  if (city) return city;
  return CITY_FALLBACKS[normalizePlaceQuery(raw)] ?? seeded;
}

/** Destination entity id for hotel search (city-level preferred). */
export async function resolveHotelDestinationId(city: string, country?: string): Promise<string | null> {
  const query = [city, country].filter(Boolean).join(", ");
  const place = await suggestFlightPlace(query);
  if (!place) return null;
  return place.cityEntityId || place.entityId || null;
}

/** Car hire pickup entity — prefer Airport, else City. */
export async function resolveCarPickupId(
  query: string,
  prefer: "Airport" | "City" = "Airport",
): Promise<{ entityId: string; name: string; skyCode?: string } | null> {
  const q = query.trim();
  if (!q) return null;
  const cacheKey = `gw:cars:suggest:${prefer}:${q.toLowerCase()}`;
  const hit = cacheGet<{ entityId: string; name: string; skyCode?: string } | null>(cacheKey);
  if (hit) return hit.value;

  const result = await gatewayGet<CarPlace[]>("/cars/suggest", {
    query: { q },
    cacheKey: `${cacheKey}:raw`,
    ttlMs: DEFAULT_TTL_MS,
  });
  if (!result.ok || !Array.isArray(result.data) || !result.data.length) {
    cacheSet(cacheKey, null, 30 * 60 * 1000);
    return null;
  }

  const places = result.data;
  const preferred =
    places.find((p) => (p.type ?? "").toLowerCase() === prefer.toLowerCase() && p.entityId) ??
    places.find((p) => p.entityId && (p.type ?? "").toLowerCase() === "airport") ??
    places.find((p) => p.entityId && (p.type ?? "").toLowerCase() === "city") ??
    places.find((p) => p.entityId);

  if (!preferred?.entityId) {
    cacheSet(cacheKey, null, 30 * 60 * 1000);
    return null;
  }

  const resolved = {
    entityId: preferred.entityId,
    name: preferred.name || q,
    skyCode: preferred.skyCode || undefined,
  };
  cacheSet(cacheKey, resolved, DEFAULT_TTL_MS);
  return resolved;
}

/** Guess currency from a formatted price string like "£850" or "£ 21.65". */
export function currencyFromFormatted(formatted: string | undefined, fallback = "GBP"): string {
  if (!formatted) return fallback;
  if (formatted.includes("£")) return "GBP";
  if (formatted.includes("€")) return "EUR";
  if (formatted.includes("$") && !formatted.includes("A$") && !formatted.includes("C$")) return "USD";
  if (/A\$/.test(formatted)) return "AUD";
  if (/C\$/.test(formatted)) return "CAD";
  const code = /\b([A-Z]{3})\b/.exec(formatted)?.[1];
  return code || fallback;
}
