import "server-only";

import data from "@/lib/airports-data.json";

/**
 * Compact world airport table generated from the public mwgg/Airports dataset
 * (OpenFlights-derived). Keyed by `city|countryCode` (lowercase city), value is
 * `[iata, lat, lng]`. Used server-side to resolve ANY destination city to an
 * IATA code + coordinates without a hardcoded per-city allowlist.
 */
type Entry = [iata: string, lat: number, lng: number];

const TABLE = data as unknown as Record<string, Entry>;

let countryNames: Map<string, string> | null = null;

/** English country name -> ISO alpha-2 code (e.g. "Brazil" -> "BR"). */
export function countryCodeForCountry(name?: string): string {
  const clean = (name ?? "").trim().toLowerCase();
  if (!clean) return "";
  if (/^[a-z]{2}$/.test(clean)) return clean.toUpperCase();
  if (!countryNames) {
    countryNames = new Map();
    try {
      const display = new Intl.DisplayNames(["en"], { type: "region" });
      for (let a = 65; a <= 90; a++) {
        for (let b = 65; b <= 90; b++) {
          const code = String.fromCharCode(a, b);
          const label = display.of(code);
          if (label && label !== code) countryNames.set(label.toLowerCase(), code);
        }
      }
    } catch {
      /* Intl.DisplayNames unavailable — fall back to empty map */
    }
    // Common aliases the ICU display names spell differently.
    countryNames.set("uk", "GB");
    countryNames.set("usa", "US");
    countryNames.set("united states of america", "US");
    countryNames.set("czech republic", "CZ");
    countryNames.set("south korea", "KR");
    countryNames.set("russia", "RU");
  }
  return countryNames.get(clean) ?? "";
}

export type ResolvedAirport = { iata: string; lat: number; lng: number };

/** English country name for an ISO alpha-2 code (e.g. "BR" -> "Brazil"). */
export function countryNameForCode(code: string): string {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return "";
  try {
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    const label = display.of(clean);
    return label && label !== clean ? label : "";
  } catch {
    return "";
  }
}

/** Finds the country name for a city using the world airport dataset. */
export function countryNameForCity(city: string): string {
  const hit = airportForCity(city);
  if (!hit) return "";
  for (const [key, value] of Object.entries(TABLE)) {
    if (value[0] === hit.iata) {
      const cc = key.split("|")[1] ?? "";
      return countryNameForCode(cc);
    }
  }
  return "";
}

/** Alternate spellings / exonyms used by the public dataset. */
const CITY_ALIASES: Record<string, string[]> = {
  kyiv: ["kiev"],
  kiev: ["kyiv"],
  mumbai: ["bombay"],
  kolkata: ["calcutta"],
  chennai: ["madras"],
  ho: ["hanoi"],
  "ho chi minh city": ["saigon"],
  "mexico city": ["mexico city"],
  "st petersburg": ["saint petersburg"],
  "saint petersburg": ["st petersburg"],
};

function lookupKeys(city: string): string[] {
  const clean = city.trim().toLowerCase();
  return [clean, ...(CITY_ALIASES[clean] ?? [])];
}

/** Looks up the primary airport for a city, optionally scoped by country. */
export function airportForCity(city: string, country?: string): ResolvedAirport | null {
  const keys = lookupKeys(city);
  if (!keys[0]) return null;
  const cc = countryCodeForCountry(country);
  if (cc) {
    for (const key of keys) {
      const hit = TABLE[`${key}|${cc}`];
      if (hit) return { iata: hit[0], lat: hit[1], lng: hit[2] };
    }
  }
  for (const key of keys) {
    for (const [tableKey, value] of Object.entries(TABLE)) {
      if (tableKey.startsWith(`${key}|`)) {
        return { iata: value[0], lat: value[1], lng: value[2] };
      }
    }
  }
  return null;
}

/** Finds the airport nearest to a coordinate (used after geocoding). */
export function nearestAirport(lat: number, lng: number, maxKm = 250): ResolvedAirport | null {
  let best: { entry: Entry; dist: number } | null = null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(lat);
  for (const value of Object.values(TABLE)) {
    const lat2 = toRad(value[1]);
    const dLat = lat2 - lat1;
    const dLng = toRad(value[2] - lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    const dist = 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
    if (!best || dist < best.dist) best = { entry: value, dist };
  }
  if (!best || best.dist > maxKm) return null;
  return { iata: best.entry[0], lat: best.entry[1], lng: best.entry[2] };
}

/** Finds an airport by its IATA code. */
export function airportByIata(iata: string): ResolvedAirport | null {
  const code = iata.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  for (const value of Object.values(TABLE)) {
    if (value[0] === code) return { iata: code, lat: value[1], lng: value[2] };
  }
  return null;
}
