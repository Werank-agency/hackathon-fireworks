export type LatLng = { lat: number; lng: number };

export type PlaceSuggestion = {
  label: string;
  shortName: string;
  lat: number;
  lng: number;
  source: "local" | "nominatim";
};

/** Coordinates for every destination city in the planner catalog. */
export const CITY_COORDS: Record<string, [number, number]> = {
  Split: [43.5081, 16.4402],
  Paris: [48.8566, 2.3522],
  Berlin: [52.52, 13.405],
  Athens: [37.9838, 23.7275],
  Bali: [-8.4095, 115.1889],
  Florence: [43.7696, 11.2558],
  Rome: [41.9028, 12.4964],
  Tokyo: [35.6762, 139.6503],
  "Mexico City": [19.4326, -99.1332],
  Marrakech: [31.6295, -7.9811],
  Amsterdam: [52.3676, 4.9041],
  Lisbon: [38.7223, -9.1393],
  Porto: [41.1579, -8.6291],
  Barcelona: [41.3874, 2.1686],
  Madrid: [40.4168, -3.7038],
  Bangkok: [13.7563, 100.5018],
  Edinburgh: [55.9533, -3.1883],
  "New York": [40.7128, -74.006],
};

export function cityCoords(city: string): LatLng | null {
  const entry = CITY_COORDS[city];
  if (!entry) return null;
  return { lat: entry[0], lng: entry[1] };
}

/** Curated origin suggestions so postcode / place search works even offline. */
export const LOCAL_ORIGINS: PlaceSuggestion[] = [
  {
    label: "Westminster, London · SW1A 1AA",
    shortName: "Westminster, London",
    lat: 51.5007,
    lng: -0.1246,
    source: "local",
  },
  {
    label: "Oxford Circus, London · W1B 3AG",
    shortName: "Oxford Circus, London",
    lat: 51.5152,
    lng: -0.1419,
    source: "local",
  },
  {
    label: "King's Cross, London · N1C 4TB",
    shortName: "King's Cross, London",
    lat: 51.5308,
    lng: -0.1238,
    source: "local",
  },
  {
    label: "Heathrow Airport · TW6 1QG",
    shortName: "Heathrow Airport",
    lat: 51.47,
    lng: -0.4543,
    source: "local",
  },
  {
    label: "Manchester · M1 1AE",
    shortName: "Manchester",
    lat: 53.4808,
    lng: -2.2426,
    source: "local",
  },
  {
    label: "Birmingham · B1 1BB",
    shortName: "Birmingham",
    lat: 52.4862,
    lng: -1.8904,
    source: "local",
  },
  {
    label: "Bristol · BS1 4DJ",
    shortName: "Bristol",
    lat: 51.4545,
    lng: -2.5879,
    source: "local",
  },
  {
    label: "Leeds · LS1 4AP",
    shortName: "Leeds",
    lat: 53.8008,
    lng: -1.5491,
    source: "local",
  },
  {
    label: "Liverpool · L1 8JQ",
    shortName: "Liverpool",
    lat: 53.4084,
    lng: -2.9916,
    source: "local",
  },
  {
    label: "Oxford · OX1 1DP",
    shortName: "Oxford",
    lat: 51.752,
    lng: -1.2577,
    source: "local",
  },
  {
    label: "Cambridge · CB2 1TN",
    shortName: "Cambridge",
    lat: 52.2053,
    lng: 0.1218,
    source: "local",
  },
  {
    label: "Brighton · BN1 1EE",
    shortName: "Brighton",
    lat: 50.8225,
    lng: -0.1372,
    source: "local",
  },
  {
    label: "Edinburgh · EH1 1YZ",
    shortName: "Edinburgh",
    lat: 55.9533,
    lng: -3.1883,
    source: "local",
  },
  {
    label: "Glasgow · G1 1XW",
    shortName: "Glasgow",
    lat: 55.8642,
    lng: -4.2518,
    source: "local",
  },
  {
    label: "Belfast · BT1 5GS",
    shortName: "Belfast",
    lat: 54.5973,
    lng: -5.9301,
    source: "local",
  },
  {
    label: "Dublin · D02 X285",
    shortName: "Dublin",
    lat: 53.3498,
    lng: -6.2603,
    source: "local",
  },
  {
    label: "Paris · 75001",
    shortName: "Paris",
    lat: 48.8566,
    lng: 2.3522,
    source: "local",
  },
  {
    label: "Amsterdam · 1012",
    shortName: "Amsterdam",
    lat: 52.3676,
    lng: 4.9041,
    source: "local",
  },
  {
    label: "Berlin · 10117",
    shortName: "Berlin",
    lat: 52.52,
    lng: 13.405,
    source: "local",
  },
  {
    label: "Madrid · 28013",
    shortName: "Madrid",
    lat: 40.4168,
    lng: -3.7038,
    source: "local",
  },
  {
    label: "Barcelona · 08002",
    shortName: "Barcelona",
    lat: 41.3874,
    lng: 2.1686,
    source: "local",
  },
  {
    label: "Rome · 00184",
    shortName: "Rome",
    lat: 41.9028,
    lng: 12.4964,
    source: "local",
  },
  {
    label: "Lisbon · 1100-148",
    shortName: "Lisbon",
    lat: 38.7223,
    lng: -9.1393,
    source: "local",
  },
  {
    label: "New York · 10001",
    shortName: "New York",
    lat: 40.7128,
    lng: -74.006,
    source: "local",
  },
];

export function searchLocalOrigins(query: string): PlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return LOCAL_ORIGINS.slice(0, 6);
  return LOCAL_ORIGINS.filter(
    (place) =>
      place.label.toLowerCase().includes(q) ||
      place.shortName.toLowerCase().includes(q),
  ).slice(0, 6);
}

function cleanNominatimLabel(displayName: string): string {
  const parts = displayName
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 2) return parts.join(", ");
  return `${parts[0]}, ${parts[parts.length - 2]}`;
}

type NominatimSearchItem = {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
};

type NominatimReverse = {
  display_name?: string;
  address?: Record<string, string>;
};

/** Live place search via OpenStreetMap Nominatim, falling back to local places. */
export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return searchLocalOrigins(q);

  const local = searchLocalOrigins(q);
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "5");
    url.searchParams.set("q", q);
    const response = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return local;
    const data = (await response.json()) as NominatimSearchItem[];
    const remote: PlaceSuggestion[] = data
      .filter((item) => item.lat && item.lon && item.display_name)
      .map((item) => ({
        label: cleanNominatimLabel(item.display_name ?? ""),
        shortName: cleanNominatimLabel(item.display_name ?? ""),
        lat: Number.parseFloat(item.lat ?? "0"),
        lng: Number.parseFloat(item.lon ?? "0"),
        source: "nominatim" as const,
      }));
    const seen = new Set<string>();
    return [...remote, ...local].filter((item) => {
      const key = `${item.label}-${item.lat.toFixed(2)}-${item.lng.toFixed(2)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);
  } catch {
    return local;
  }
}

export type ResolvedAddress = {
  /** Short "locality, city" name used for the journey origin. */
  shortName: string;
  /** Street-level address shown under the pin. */
  address: string;
};

/** Street-level reverse geocode for a pickup pin (house number, road, postcode). */
export async function reverseGeocodeAddress(
  lat: number,
  lng: number,
): Promise<ResolvedAddress | null> {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", "18");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as NominatimReverse;
    const address = data.address ?? {};
    const road = address.road || address.pedestrian || address.footway || address.path || "";
    const house = address.house_number || "";
    const postcode = address.postcode || "";
    const line1 = [house, road].filter(Boolean).join(" ").trim();
    const line2 = [postcode, address.city || address.town || address.village || ""]
      .filter(Boolean)
      .join(" ")
      .trim();
    const street = [line1, line2].filter(Boolean).join(", ");

    const locality =
      address.suburb ||
      address.neighbourhood ||
      address.city_district ||
      address.city ||
      address.town ||
      address.village ||
      address.county ||
      "";
    const city = address.city || address.town || address.village || address.state || "";
    const parts = [locality, city].filter(
      (part, index, arr) => part && arr.indexOf(part) === index,
    );
    const shortName = parts.length
      ? parts.join(", ")
      : data.display_name
        ? cleanNominatimLabel(data.display_name)
        : `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
    return { shortName, address: street };
  } catch {
    return null;
  }
}

/** Reverse geocode a map pin into a friendly place name. */
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<string> {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("zoom", "14");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("reverse failed");
    const data = (await response.json()) as NominatimReverse;
    const address = data.address ?? {};
    const locality =
      address.suburb ||
      address.neighbourhood ||
      address.city_district ||
      address.city ||
      address.town ||
      address.village ||
      address.county ||
      "";
    const city = address.city || address.town || address.village || address.state || "";
    const parts = [locality, city].filter(
      (part, index, arr) => part && arr.indexOf(part) === index,
    );
    if (parts.length) return parts.join(", ");
    if (data.display_name) return cleanNominatimLabel(data.display_name);
  } catch {
    // Fall back to a coordinate label.
  }
  return `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}
