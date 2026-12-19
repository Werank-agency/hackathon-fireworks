import "server-only";

import { cacheGet, cacheSet } from "@/lib/inventory/cache";
import type { LatLng } from "@/lib/city-coords";

type NominatimResult = {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
};

const GEOCODE_TTL_MS = 24 * 60 * 60 * 1000;
const GEOCODE_USER_AGENT = "doablely-travel-demo/1.0 (demo@doablely.com)";

/**
 * Geocodes a city name via OpenStreetMap Nominatim (free, no key). Results are
 * cached in-process for 24h so each destination is geocoded at most once.
 * Never throws — returns null when the lookup fails.
 */
export async function geocodeCity(
  city: string,
  country?: string,
): Promise<{ coords: LatLng; name?: string } | null> {
  const cleanCity = city.trim();
  if (!cleanCity) return null;
  const query = country ? `${cleanCity}, ${country}` : cleanCity;
  const cacheKey = `geocode:${query.toLowerCase()}`;
  const cached = cacheGet<{ coords: LatLng; name?: string }>(cacheKey);
  if (cached) return cached.value;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    url.searchParams.set("q", query);
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": GEOCODE_USER_AGENT },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const results = (await response.json()) as NominatimResult[];
    const first = results?.[0];
    const lat = Number.parseFloat(first?.lat ?? "");
    const lng = Number.parseFloat(first?.lon ?? "");
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const value = { coords: { lat, lng }, name: first?.name };
    cacheSet(cacheKey, value, GEOCODE_TTL_MS);
    return value;
  } catch {
    return null;
  }
}
