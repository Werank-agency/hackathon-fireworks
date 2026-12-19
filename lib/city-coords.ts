export type LatLng = { lat: number; lng: number };

export type PlaceSuggestion = {
  label: string;
  shortName: string;
  lat: number;
  lng: number;
  source: "local" | "nominatim";
  /** ISO country code when known (used for ranking / quick picks). */
  countryCode?: string;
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
  // Expanded catalog
  Dubrovnik: [42.6507, 18.0944],
  Lyon: [45.764, 4.8358],
  Marseille: [43.2965, 5.3698],
  Nice: [43.7102, 7.262],
  Munich: [48.1351, 11.582],
  Hamburg: [53.5511, 9.9937],
  Santorini: [36.3932, 25.4615],
  Jakarta: [-6.2088, 106.8456],
  Venice: [45.4408, 12.3155],
  Milan: [45.4642, 9.19],
  Kyoto: [35.0116, 135.7681],
  Osaka: [34.6937, 135.5023],
  Cancún: [21.1619, -86.834],
  Casablanca: [33.5731, -7.5898],
  Funchal: [32.6507, -16.9087],
  Seville: [37.3891, -5.9845],
  Valencia: [39.4699, -0.3763],
  Mallorca: [39.6953, 3.0178],
  "Chiang Mai": [18.7883, 98.9853],
  Phuket: [7.8804, 98.3923],
  Manchester: [53.4808, -2.2426],
  Glasgow: [55.8642, -4.2518],
  "Los Angeles": [34.0522, -118.2437],
  Miami: [25.7617, -80.1918],
  "San Francisco": [37.7749, -122.4194],
  Vienna: [48.2082, 16.3738],
  Brussels: [50.8503, 4.3517],
  Prague: [50.0755, 14.4378],
  Copenhagen: [55.6761, 12.5683],
  Helsinki: [60.1699, 24.9384],
  Budapest: [47.4979, 19.0402],
  Reykjavik: [64.1466, -21.9426],
  Dublin: [53.3498, -6.2603],
  Oslo: [59.9139, 10.7522],
  Warsaw: [52.2297, 21.0122],
  Krakow: [50.0647, 19.945],
  Gdansk: [54.352, 18.6466],
  Stockholm: [59.3293, 18.0686],
  Zurich: [47.3769, 8.5417],
  Istanbul: [41.0082, 28.9784],
  Antalya: [36.8969, 30.7133],
  Dubai: [25.2048, 55.2708],
  Seoul: [37.5665, 126.978],
  Singapore: [1.3521, 103.8198],
  Hanoi: [21.0278, 105.8342],
  "Ho Chi Minh City": [10.8231, 106.6297],
  Mumbai: [19.076, 72.8777],
  "New Delhi": [28.6139, 77.209],
  Sydney: [-33.8688, 151.2093],
  Melbourne: [-37.8136, 144.9631],
  "Rio de Janeiro": [-22.9068, -43.1729],
  Toronto: [43.6532, -79.3832],
  Vancouver: [49.2827, -123.1207],
  "Cape Town": [-33.9249, 18.4241],
  Cairo: [30.0444, 31.2357],
};

export function cityCoords(city: string): LatLng | null {
  const entry = CITY_COORDS[city];
  if (!entry) return null;
  return { lat: entry[0], lng: entry[1] };
}

/**
 * One-tap origin countries shown under the map. Each entry is a capital-city
 * pin so the map jumps to a useful pickup area immediately.
 */
export const QUICK_ORIGIN_COUNTRIES: {
  country: string;
  place: PlaceSuggestion;
}[] = [
  {
    country: "Poland",
    place: {
      label: "Warsaw, Poland",
      shortName: "Warsaw, Poland",
      lat: 52.2297,
      lng: 21.0122,
      source: "local",
      countryCode: "pl",
    },
  },
  {
    country: "Germany",
    place: {
      label: "Berlin, Germany",
      shortName: "Berlin, Germany",
      lat: 52.52,
      lng: 13.405,
      source: "local",
      countryCode: "de",
    },
  },
  {
    country: "Spain",
    place: {
      label: "Madrid, Spain",
      shortName: "Madrid, Spain",
      lat: 40.4168,
      lng: -3.7038,
      source: "local",
      countryCode: "es",
    },
  },
  {
    country: "France",
    place: {
      label: "Paris, France",
      shortName: "Paris, France",
      lat: 48.8566,
      lng: 2.3522,
      source: "local",
      countryCode: "fr",
    },
  },
];

/** Curated origin suggestions so postcode / place search works even offline. */
export const LOCAL_ORIGINS: PlaceSuggestion[] = [
  {
    label: "London, United Kingdom",
    shortName: "London",
    lat: 51.5074,
    lng: -0.1278,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Westminster, London · SW1A 1AA",
    shortName: "Westminster, London",
    lat: 51.5007,
    lng: -0.1246,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Oxford Circus, London · W1B 3AG",
    shortName: "Oxford Circus, London",
    lat: 51.5152,
    lng: -0.1419,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "King's Cross, London · N1C 4TB",
    shortName: "King's Cross, London",
    lat: 51.5308,
    lng: -0.1238,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Heathrow Airport · TW6 1QG",
    shortName: "Heathrow Airport",
    lat: 51.47,
    lng: -0.4543,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Manchester, United Kingdom · M1 1AE",
    shortName: "Manchester",
    lat: 53.4808,
    lng: -2.2426,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Birmingham, United Kingdom · B1 1BB",
    shortName: "Birmingham",
    lat: 52.4862,
    lng: -1.8904,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Edinburgh, United Kingdom · EH1 1YZ",
    shortName: "Edinburgh",
    lat: 55.9533,
    lng: -3.1883,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Glasgow, United Kingdom · G1 1XW",
    shortName: "Glasgow",
    lat: 55.8642,
    lng: -4.2518,
    source: "local",
    countryCode: "gb",
  },
  {
    label: "Dublin, Ireland · D02 X285",
    shortName: "Dublin",
    lat: 53.3498,
    lng: -6.2603,
    source: "local",
    countryCode: "ie",
  },
  {
    label: "Warsaw, Poland",
    shortName: "Warsaw, Poland",
    lat: 52.2297,
    lng: 21.0122,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Kraków, Poland",
    shortName: "Kraków, Poland",
    lat: 50.0647,
    lng: 19.945,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Gdańsk, Poland",
    shortName: "Gdańsk, Poland",
    lat: 54.352,
    lng: 18.6466,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Wrocław, Poland",
    shortName: "Wrocław, Poland",
    lat: 51.1079,
    lng: 17.0385,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Poznań, Poland",
    shortName: "Poznań, Poland",
    lat: 52.4064,
    lng: 16.9252,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Poland",
    shortName: "Poland",
    lat: 52.2297,
    lng: 21.0122,
    source: "local",
    countryCode: "pl",
  },
  {
    label: "Berlin, Germany · 10117",
    shortName: "Berlin, Germany",
    lat: 52.52,
    lng: 13.405,
    source: "local",
    countryCode: "de",
  },
  {
    label: "Munich, Germany",
    shortName: "Munich, Germany",
    lat: 48.1351,
    lng: 11.582,
    source: "local",
    countryCode: "de",
  },
  {
    label: "Germany",
    shortName: "Germany",
    lat: 52.52,
    lng: 13.405,
    source: "local",
    countryCode: "de",
  },
  {
    label: "Paris, France · 75001",
    shortName: "Paris, France",
    lat: 48.8566,
    lng: 2.3522,
    source: "local",
    countryCode: "fr",
  },
  {
    label: "France",
    shortName: "France",
    lat: 48.8566,
    lng: 2.3522,
    source: "local",
    countryCode: "fr",
  },
  {
    label: "Madrid, Spain · 28013",
    shortName: "Madrid, Spain",
    lat: 40.4168,
    lng: -3.7038,
    source: "local",
    countryCode: "es",
  },
  {
    label: "Barcelona, Spain · 08002",
    shortName: "Barcelona, Spain",
    lat: 41.3874,
    lng: 2.1686,
    source: "local",
    countryCode: "es",
  },
  {
    label: "Spain",
    shortName: "Spain",
    lat: 40.4168,
    lng: -3.7038,
    source: "local",
    countryCode: "es",
  },
  {
    label: "Amsterdam, Netherlands · 1012",
    shortName: "Amsterdam, Netherlands",
    lat: 52.3676,
    lng: 4.9041,
    source: "local",
    countryCode: "nl",
  },
  {
    label: "Rome, Italy · 00184",
    shortName: "Rome, Italy",
    lat: 41.9028,
    lng: 12.4964,
    source: "local",
    countryCode: "it",
  },
  {
    label: "Lisbon, Portugal · 1100-148",
    shortName: "Lisbon, Portugal",
    lat: 38.7223,
    lng: -9.1393,
    source: "local",
    countryCode: "pt",
  },
  {
    label: "New York, United States · 10001",
    shortName: "New York",
    lat: 40.7128,
    lng: -74.006,
    source: "local",
    countryCode: "us",
  },
];

export function searchLocalOrigins(query: string): PlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return LOCAL_ORIGINS.slice(0, 6);

  const scored = LOCAL_ORIGINS.map((place) => {
    const label = place.label.toLowerCase();
    const short = place.shortName.toLowerCase();
    let score = 0;
    if (short === q || label === q) score = 100;
    else if (short.startsWith(q) || label.startsWith(q)) score = 80;
    else if (short.includes(q) || label.includes(q)) score = 50;
    else if (q.includes(short) || q.includes(label.split(" · ")[0] ?? ""))
      score = 40;
    return { place, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((item) => item.place).slice(0, 6);
}

type NominatimSearchItem = {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  class?: string;
  importance?: number;
  address?: Record<string, string>;
};

type NominatimReverse = {
  display_name?: string;
  address?: Record<string, string>;
};

function countryFromAddress(address?: Record<string, string>): string {
  if (!address) return "";
  return address.country || "";
}

function formatPlaceLabel(
  item: NominatimSearchItem,
): { label: string; shortName: string; countryCode?: string } {
  const address = item.address ?? {};
  const name =
    item.name ||
    address.city ||
    address.town ||
    address.village ||
    address.hamlet ||
    address.municipality ||
    address.suburb ||
    address.postcode ||
    "";
  const city =
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.state ||
    "";
  const country = countryFromAddress(address);
  const postcode = address.postcode || "";
  const countryCode = address.country_code?.toLowerCase();

  const primary =
    name && city && name.toLowerCase() !== city.toLowerCase()
      ? `${name}, ${city}`
      : name || city || cleanNominatimLabel(item.display_name ?? "");

  const withCountry =
    country && !primary.toLowerCase().includes(country.toLowerCase())
      ? `${primary}, ${country}`
      : primary;

  const label = postcode ? `${withCountry} · ${postcode}` : withCountry;
  const shortName = withCountry;
  return { label, shortName, countryCode };
}

function cleanNominatimLabel(displayName: string): string {
  const parts = displayName
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 2) return parts.join(", ");
  // Keep place + country (last meaningful part), skip admin noise.
  const country = parts[parts.length - 1];
  return `${parts[0]}, ${country}`;
}

function rankRemote(
  query: string,
  item: PlaceSuggestion,
  meta?: { importance?: number; type?: string },
): number {
  const q = query.trim().toLowerCase();
  const short = item.shortName.toLowerCase();
  const label = item.label.toLowerCase();
  let score = (meta?.importance ?? 0) * 20;

  if (short === q || label.startsWith(`${q},`)) score += 100;
  else if (short.startsWith(q) || label.startsWith(q)) score += 60;
  else if (short.includes(q) || label.includes(q)) score += 25;

  // Prefer real settlements / countries over random POIs.
  const type = meta?.type ?? "";
  if (
    type === "city" ||
    type === "town" ||
    type === "administrative" ||
    type === "country" ||
    type === "postcode"
  ) {
    score += 30;
  }

  // Prefer European capitals when the query is a bare city name (common
  // travel-origin case) — avoids London Ontario / Paris Texas first hits.
  if (
    !q.includes(",") &&
    item.countryCode &&
    ["gb", "pl", "de", "fr", "es", "it", "nl", "pt", "ie"].includes(
      item.countryCode,
    )
  ) {
    score += 15;
  }

  return score;
}

function mapNominatimItem(item: NominatimSearchItem): PlaceSuggestion | null {
  if (!item.lat || !item.lon) return null;
  const lat = Number.parseFloat(item.lat);
  const lng = Number.parseFloat(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const formatted = formatPlaceLabel(item);
  return {
    label: formatted.label,
    shortName: formatted.shortName,
    lat,
    lng,
    source: "nominatim",
    countryCode: formatted.countryCode,
  };
}

/** Live place search via our Nominatim proxy, falling back to local places. */
export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return searchLocalOrigins(q);

  const local = searchLocalOrigins(q);

  // Exact / strong local hits first (Poland, London, Warsaw…) so typing a
  // known country or capital never jumps to the wrong continent.
  const strongLocal = local.filter((place) => {
    const short = place.shortName.toLowerCase();
    const label = place.label.toLowerCase();
    const needle = q.toLowerCase();
    return (
      short === needle ||
      label === needle ||
      short.startsWith(`${needle},`) ||
      label.startsWith(`${needle},`) ||
      short.startsWith(needle)
    );
  });

  try {
    const response = await fetch(
      `/api/places/search?q=${encodeURIComponent(q)}`,
      { signal, headers: { Accept: "application/json" } },
    );
    if (!response.ok) {
      return strongLocal.length ? strongLocal : local;
    }
    const payload = (await response.json()) as {
      results?: NominatimSearchItem[];
    };
    const ranked = (payload.results ?? [])
      .map((item) => {
        const mapped = mapNominatimItem(item);
        if (!mapped) return null;
        return {
          place: mapped,
          score: rankRemote(q, mapped, {
            importance: item.importance,
            type: item.type,
          }),
        };
      })
      .filter((item): item is { place: PlaceSuggestion; score: number } =>
        Boolean(item),
      )
      .sort((a, b) => b.score - a.score)
      .map((item) => item.place);

    const seen = new Set<string>();
    const merged = [...strongLocal, ...ranked, ...local].filter((item) => {
      const key = `${item.shortName.toLowerCase()}-${item.lat.toFixed(2)}-${item.lng.toFixed(2)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return merged.slice(0, 8);
  } catch {
    return strongLocal.length ? strongLocal : local;
  }
}

export type ResolvedAddress = {
  /** Short "locality, city" name used for the journey origin. */
  shortName: string;
  /** Street-level address shown under the pin. */
  address: string;
};

function buildResolvedAddress(data: NominatimReverse): ResolvedAddress {
  const address = data.address ?? {};
  const road =
    address.road ||
    address.pedestrian ||
    address.footway ||
    address.path ||
    "";
  const house = address.house_number || "";
  const postcode = address.postcode || "";
  const line1 = [house, road].filter(Boolean).join(" ").trim();
  const localityCity =
    address.city || address.town || address.village || address.municipality || "";
  const line2 = [postcode, localityCity].filter(Boolean).join(" ").trim();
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
  const city =
    address.city ||
    address.town ||
    address.village ||
    address.state ||
    "";
  const country = address.country || "";
  const parts = [locality, city].filter(
    (part, index, arr) => part && arr.indexOf(part) === index,
  );
  let shortName = parts.length
    ? parts.join(", ")
    : data.display_name
      ? cleanNominatimLabel(data.display_name)
      : "";
  if (
    country &&
    shortName &&
    !shortName.toLowerCase().includes(country.toLowerCase())
  ) {
    shortName = `${shortName}, ${country}`;
  }
  if (!shortName) {
    shortName = country || "Unknown place";
  }
  return { shortName, address: street };
}

/** Street-level reverse geocode for a pickup pin (house number, road, postcode). */
export async function reverseGeocodeAddress(
  lat: number,
  lng: number,
): Promise<ResolvedAddress | null> {
  try {
    const response = await fetch(
      `/api/places/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&zoom=18`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as NominatimReverse;
    if (!data.address && !data.display_name) return null;
    return buildResolvedAddress(data);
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
    const response = await fetch(
      `/api/places/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&zoom=14`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw new Error("reverse failed");
    const data = (await response.json()) as NominatimReverse;
    return buildResolvedAddress(data).shortName;
  } catch {
    // Fall back to a coordinate label.
  }
  return `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}
