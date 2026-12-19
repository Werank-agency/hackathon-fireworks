import { NextRequest, NextResponse } from "next/server";

const NOMINATIM_UA = "doablely-travel-demo/1.0 (demo@doablely.com)";

type NominatimItem = {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  class?: string;
  importance?: number;
  address?: Record<string, string>;
};

/**
 * Server-side Nominatim search. Browser clients cannot set a User-Agent, and
 * free-form queries are ambiguous (London Ontario, Paris TX) — this route
 * applies postcode/country heuristics before hitting OSM.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchNominatim(q);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}

async function searchNominatim(query: string): Promise<NominatimItem[]> {
  const postcode = detectPostcode(query);
  if (postcode) {
    const structured = await fetchNominatim({
      postalcode: postcode.code,
      countrycodes: postcode.countrycodes,
      limit: "6",
    });
    if (structured.length) return structured;
  }

  const countryCode = detectCountryCode(query);
  if (countryCode && looksLikeCountryOnly(query)) {
    const asCountry = await fetchNominatim({
      q: query,
      featureType: "country",
      limit: "3",
    });
    if (asCountry.length) return asCountry;
  }

  // Free-form with address details. Prefer cities/settlements when the query
  // looks like a place name rather than a street address.
  const params: Record<string, string> = {
    q: query,
    limit: "8",
  };
  if (countryCode) {
    params.countrycodes = countryCode;
  } else if (looksLikeCityOrTown(query)) {
    params.featureType = "settlement";
  }

  const primary = await fetchNominatim(params);
  if (primary.length) return primary;

  // Retry without featureType / country filter if the first pass was empty.
  return fetchNominatim({ q: query, limit: "8" });
}

async function fetchNominatim(
  params: Record<string, string>,
): Promise<NominatimItem[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": NOMINATIM_UA,
    },
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!response.ok) return [];
  const data = (await response.json()) as NominatimItem[];
  return Array.isArray(data) ? data : [];
}

type PostcodeMatch = { code: string; countrycodes: string };

function detectPostcode(query: string): PostcodeMatch | null {
  const q = query.trim();

  // UK outward+inward, e.g. SW1A 1AA / SW1A1AA
  if (/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(q)) {
    return { code: q.toUpperCase().replace(/\s+/, " "), countrycodes: "gb" };
  }
  // Poland: 00-001 or 00001
  if (/^\d{2}-?\d{3}$/.test(q)) {
    const digits = q.replace("-", "");
    return {
      code: `${digits.slice(0, 2)}-${digits.slice(2)}`,
      countrycodes: "pl",
    };
  }
  // Netherlands: 1012 AB
  if (/^\d{4}\s*[A-Z]{2}$/i.test(q)) {
    return {
      code: q.toUpperCase().replace(/\s+/, " "),
      countrycodes: "nl",
    };
  }
  // Germany / France / Spain / Italy style 5-digit
  if (/^\d{5}$/.test(q)) {
    return { code: q, countrycodes: "de,fr,es,it,pl" };
  }
  // US ZIP
  if (/^\d{5}(-\d{4})?$/.test(q)) {
    return { code: q, countrycodes: "us" };
  }
  // Ireland Eircode
  if (/^[A-Z]\d{2}\s*[A-Z0-9]{4}$/i.test(q)) {
    return {
      code: q.toUpperCase().replace(/\s+/, ""),
      countrycodes: "ie",
    };
  }
  return null;
}

const COUNTRY_ALIASES: Record<string, string> = {
  poland: "pl",
  polska: "pl",
  germany: "de",
  deutschland: "de",
  spain: "es",
  españa: "es",
  espana: "es",
  france: "fr",
  italy: "it",
  italia: "it",
  netherlands: "nl",
  holland: "nl",
  "united kingdom": "gb",
  uk: "gb",
  britain: "gb",
  england: "gb",
  scotland: "gb",
  wales: "gb",
  ireland: "ie",
  portugal: "pt",
  usa: "us",
  "united states": "us",
  america: "us",
  japan: "jp",
  mexico: "mx",
  greece: "gr",
  croatia: "hr",
  morocco: "ma",
  thailand: "th",
  indonesia: "id",
};

function detectCountryCode(query: string): string | null {
  const lower = query.trim().toLowerCase();
  if (COUNTRY_ALIASES[lower]) return COUNTRY_ALIASES[lower];

  // "Warsaw, Poland" / "Krakow Poland"
  for (const [name, code] of Object.entries(COUNTRY_ALIASES)) {
    if (lower.endsWith(`, ${name}`) || lower.endsWith(` ${name}`)) {
      return code;
    }
  }
  return null;
}

function looksLikeCountryOnly(query: string): boolean {
  const lower = query.trim().toLowerCase();
  return lower in COUNTRY_ALIASES;
}

function looksLikeCityOrTown(query: string): boolean {
  const q = query.trim();
  if (/\d/.test(q)) return false;
  if (q.includes(",")) return false;
  const words = q.split(/\s+/);
  return words.length >= 1 && words.length <= 3;
}
