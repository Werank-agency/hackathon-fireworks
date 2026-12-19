import { findCityMention } from "@/lib/journey-engine";

/** Country or region names travellers type instead of a city. */
const PLACE_CITIES: Record<string, { city: string; country: string }> = {
  uk: { city: "London", country: "United Kingdom" },
  "u.k": { city: "London", country: "United Kingdom" },
  "united kingdom": { city: "London", country: "United Kingdom" },
  britain: { city: "London", country: "United Kingdom" },
  "great britain": { city: "London", country: "United Kingdom" },
  england: { city: "London", country: "United Kingdom" },
  scotland: { city: "Edinburgh", country: "United Kingdom" },
  ukraine: { city: "Kyiv", country: "Ukraine" },
  poland: { city: "Warsaw", country: "Poland" },
  portugal: { city: "Lisbon", country: "Portugal" },
  spain: { city: "Madrid", country: "Spain" },
  france: { city: "Paris", country: "France" },
  italy: { city: "Rome", country: "Italy" },
  germany: { city: "Berlin", country: "Germany" },
  netherlands: { city: "Amsterdam", country: "Netherlands" },
  croatia: { city: "Split", country: "Croatia" },
  greece: { city: "Athens", country: "Greece" },
  indonesia: { city: "Bali", country: "Indonesia" },
  japan: { city: "Tokyo", country: "Japan" },
  mexico: { city: "Mexico City", country: "Mexico" },
  morocco: { city: "Marrakech", country: "Morocco" },
  thailand: { city: "Bangkok", country: "Thailand" },
  austria: { city: "Vienna", country: "Austria" },
  belgium: { city: "Brussels", country: "Belgium" },
  czechia: { city: "Prague", country: "Czechia" },
  "czech republic": { city: "Prague", country: "Czechia" },
  denmark: { city: "Copenhagen", country: "Denmark" },
  finland: { city: "Helsinki", country: "Finland" },
  hungary: { city: "Budapest", country: "Hungary" },
  iceland: { city: "Reykjavik", country: "Iceland" },
  ireland: { city: "Dublin", country: "Ireland" },
  norway: { city: "Oslo", country: "Norway" },
  sweden: { city: "Stockholm", country: "Sweden" },
  switzerland: { city: "Zurich", country: "Switzerland" },
  turkey: { city: "Istanbul", country: "Türkiye" },
  türkiye: { city: "Istanbul", country: "Türkiye" },
  turkiye: { city: "Istanbul", country: "Türkiye" },
  uae: { city: "Dubai", country: "United Arab Emirates" },
  "united arab emirates": { city: "Dubai", country: "United Arab Emirates" },
  "south korea": { city: "Seoul", country: "South Korea" },
  korea: { city: "Seoul", country: "South Korea" },
  singapore: { city: "Singapore", country: "Singapore" },
  vietnam: { city: "Hanoi", country: "Vietnam" },
  india: { city: "New Delhi", country: "India" },
  australia: { city: "Sydney", country: "Australia" },
  brazil: { city: "Rio de Janeiro", country: "Brazil" },
  canada: { city: "Toronto", country: "Canada" },
  "south africa": { city: "Cape Town", country: "South Africa" },
  egypt: { city: "Cairo", country: "Egypt" },
  usa: { city: "New York", country: "United States" },
  us: { city: "New York", country: "United States" },
  "united states": { city: "New York", country: "United States" },
  america: { city: "New York", country: "United States" },
  warsaw: { city: "Warsaw", country: "Poland" },
  kyiv: { city: "Kyiv", country: "Ukraine" },
  kiev: { city: "Kyiv", country: "Ukraine" },
  london: { city: "London", country: "United Kingdom" },
  krakow: { city: "Krakow", country: "Poland" },
  kraków: { city: "Krakow", country: "Poland" },
  cracow: { city: "Krakow", country: "Poland" },
};

function cleanPlace(value: string): string {
  return value
    .replace(/\b(please|thanks|thank you)\b/gi, "")
    .replace(/[?.!,]+$/g, "")
    .trim();
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Turn a typed place into a city. Countries become their main city. */
export function resolvePlace(raw: string): { city: string; country: string } | null {
  const text = cleanPlace(raw);
  if (!text) return null;
  const key = text.toLowerCase().replace(/\./g, "");
  const mapped = PLACE_CITIES[key];
  if (mapped) return mapped;
  const catalog = findCityMention(text);
  if (catalog && text.toLowerCase().includes(catalog.city.toLowerCase())) {
    return { city: catalog.city, country: catalog.country };
  }
  if (/^(the|a|an|my|this|that|it|there)$/i.test(text)) return null;
  return { city: titleCase(text), country: "" };
}

export type TripRoute = {
  origin?: string;
  city?: string;
  country?: string;
};

/**
 * Reads "from Poland to UK" / "ukraine to warsaw" as an origin city and a
 * destination city. Countries are replaced with their main city.
 */
export function parseTripRoute(text: string): TripRoute {
  const route: TripRoute = {};
  const fromTo = text.match(
    /\bfrom\s+(.+?)\s+to\s+(.+?)(?=\s+(?:for|budget|with|on|in)\b|[,.]|$)/i,
  );
  if (fromTo) {
    const origin = resolvePlace(fromTo[1]);
    const destination = resolvePlace(fromTo[2]);
    if (origin) route.origin = origin.city;
    if (destination) {
      route.city = destination.city;
      route.country = destination.country;
    }
    return route;
  }

  const toOnly = text.match(/\b(?:to|visit|go to)\s+(.+?)(?=\s+(?:for|budget|with|from|on)\b|[,.]|$)/i);
  if (toOnly) {
    const destination = resolvePlace(toOnly[1]);
    if (destination) {
      route.city = destination.city;
      route.country = destination.country;
    }
  }

  const fromOnly = text.match(/\bfrom\s+(.+?)(?=\s+(?:to|for|budget|with|on)\b|[,.]|$)/i);
  if (fromOnly) {
    const origin = resolvePlace(fromOnly[1]);
    if (origin) route.origin = origin.city;
  }
  return route;
}

/** Party size from phrases like "2 adults and 1 child" or "2 people and 1 kid". */
export function parseParty(text: string): { adults?: number; children?: number } {
  const party: { adults?: number; children?: number } = {};
  const adults = text.match(/\b(\d+)\s*(?:adults?|people|persons?|travellers?|travelers?)\b/i);
  const children = text.match(/\b(\d+)\s*(?:kids?|children|child)\b/i);
  if (adults) party.adults = Math.max(1, Number.parseInt(adults[1], 10));
  if (children) party.children = Math.max(0, Number.parseInt(children[1], 10));
  if (/\b(?:a|one|1)\s+kid\b/i.test(text) && party.children == null) party.children = 1;
  return party;
}
