import "server-only";

import { CITY_COORDS, type LatLng } from "@/lib/city-coords";
import { airportForCity, nearestAirport } from "@/lib/airports-dataset";
import { geocodeCity } from "@/lib/hotelbeds/geocode";

export type DestinationCodes = {
  /** Airport IATA code used by Transfers and Car Hire (e.g. LIS). */
  airport: string;
  /** Hotelbeds Activities destination code (e.g. LIS, ROM, NYC). */
  destination: string;
  coords: LatLng | null;
};

/**
 * Hotelbeds uses IATA city/airport codes for transfers and car hire and its own
 * destination codes for activities. Catalog cities map explicitly; any other
 * city is resolved from the world airport dataset (and geocoded on demand).
 */
const CITY_CODES: Record<string, { airport: string; destination: string }> = {
  Split: { airport: "SPU", destination: "SPU" },
  Paris: { airport: "CDG", destination: "PAR" },
  Berlin: { airport: "BER", destination: "BER" },
  Athens: { airport: "ATH", destination: "ATH" },
  Bali: { airport: "DPS", destination: "DPS" },
  Florence: { airport: "FLR", destination: "FLR" },
  Rome: { airport: "FCO", destination: "ROM" },
  Tokyo: { airport: "HND", destination: "TYO" },
  "Mexico City": { airport: "MEX", destination: "MEX" },
  Marrakech: { airport: "RAK", destination: "RAK" },
  Amsterdam: { airport: "AMS", destination: "AMS" },
  Lisbon: { airport: "LIS", destination: "LIS" },
  Porto: { airport: "OPO", destination: "OPO" },
  Barcelona: { airport: "BCN", destination: "BCN" },
  Madrid: { airport: "MAD", destination: "MAD" },
  Bangkok: { airport: "BKK", destination: "BKK" },
  Edinburgh: { airport: "EDI", destination: "EDI" },
  "New York": { airport: "JFK", destination: "NYC" },
};

function catalogEntry(city: string): { airport: string; destination: string } | undefined {
  const key = city.trim();
  return (
    CITY_CODES[key] ??
    Object.entries(CITY_CODES).find(
      ([name]) => name.toLowerCase() === key.toLowerCase(),
    )?.[1]
  );
}

function catalogCoords(city: string): LatLng | null {
  const key = city.trim();
  const hit =
    CITY_COORDS[key] ??
    Object.entries(CITY_COORDS).find(
      ([name]) => name.toLowerCase() === key.toLowerCase(),
    )?.[1];
  return hit ? { lat: hit[0], lng: hit[1] } : null;
}

/** Synchronous resolution: catalog + world airport dataset (no network). */
export function destinationCodes(city: string, country?: string): DestinationCodes {
  const match = catalogEntry(city);
  const airport = airportForCity(city, country);
  const coords =
    catalogCoords(city) ??
    (airport ? { lat: airport.lat, lng: airport.lng } : null);
  const airportCode = match?.airport ?? airport?.iata ?? "";
  return {
    airport: airportCode,
    // Hotelbeds activity destination codes follow the IATA city code; the
    // catalog overrides where Hotelbeds uses a different city code.
    destination: match?.destination ?? airportCode,
    coords,
  };
}

/**
 * Full resolution for arbitrary destinations: catalog -> airport dataset ->
 * Nominatim geocode + nearest airport. Cached (24h for geocoding).
 */
export async function resolveDestinationCodes(
  city: string,
  country?: string,
): Promise<DestinationCodes> {
  const base = destinationCodes(city, country);
  if (base.airport && base.coords) return base;

  const geo = await geocodeCity(city, country);
  const coords = base.coords ?? geo?.coords ?? null;
  let airport = base.airport;
  if (!airport && coords) {
    airport = nearestAirport(coords.lat, coords.lng)?.iata ?? "";
  }
  return {
    airport,
    destination: base.destination || airport,
    coords,
  };
}

/** Client source market for Hotelbeds pricing (ISO 3166-1 alpha-2). */
export function sourceMarket(): string {
  return process.env.HOTELBEDS_SOURCE_MARKET?.trim().toUpperCase() || "GB";
}

/** Formats coordinates with the 3 decimals the Transfers GPS type requires. */
export function gpsCode(coords: LatLng): string {
  return `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
}
