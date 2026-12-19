/**
 * Client-safe airport-code mapping shared by the flight adapter (server) and
 * the journey engine's illustrative fallback (client + server).
 */

/** Maps free-text origins (e.g. "Westminster, London", "Manchester") to IATA city codes. */
const ORIGIN_CODES: Array<{ pattern: RegExp; code: string }> = [
  { pattern: /\blondon\b|\bheathrow\b|\bgatwick\b|\bstansted\b|\bluton\b|\bcity airport\b/i, code: "LON" },
  { pattern: /\bmanchester\b/i, code: "MAN" },
  { pattern: /\bbirmingham\b/i, code: "BHX" },
  { pattern: /\bbristol\b/i, code: "BRS" },
  { pattern: /\bleeds\b/i, code: "LBA" },
  { pattern: /\bliverpool\b/i, code: "LPL" },
  { pattern: /\boxford\b/i, code: "OXF" },
  { pattern: /\bcambridge\b/i, code: "CBG" },
  { pattern: /\bbrighton\b/i, code: "BSH" },
  { pattern: /\bedinburgh\b/i, code: "EDI" },
  { pattern: /\bglasgow\b/i, code: "GLA" },
  { pattern: /\bbelfast\b/i, code: "BFS" },
  { pattern: /\bdublin\b/i, code: "DUB" },
  { pattern: /\bparis\b/i, code: "PAR" },
  { pattern: /\bamsterdam\b/i, code: "AMS" },
  { pattern: /\bberlin\b/i, code: "BER" },
  { pattern: /\bmadrid\b/i, code: "MAD" },
  { pattern: /\bbarcelona\b/i, code: "BCN" },
  { pattern: /\brome\b/i, code: "ROM" },
  { pattern: /\blisbon\b/i, code: "LIS" },
  { pattern: /\bnew york\b|\bjfk\b|\bnewark\b/i, code: "NYC" },
  { pattern: /\bkyiv\b|\bkiev\b|\bukraine\b/i, code: "KBP" },
  { pattern: /\bwarsaw\b|\bchopin\b/i, code: "WAW" },
];

export function originAirportCode(origin: string): string {
  const text = origin.trim();
  if (!text) return "LON";
  for (const { pattern, code } of ORIGIN_CODES) {
    if (pattern.test(text)) return code;
  }
  // Raw IATA code passthrough when the whole string is 3 letters.
  const raw = text.toUpperCase();
  if (/^[A-Z]{3}$/.test(raw)) return raw;
  return "LON";
}

/** Airport IATA code for a catalog destination city. */
const CITY_AIRPORTS: Record<string, string> = {
  Split: "SPU",
  Paris: "CDG",
  Berlin: "BER",
  Athens: "ATH",
  Bali: "DPS",
  Florence: "FLR",
  Rome: "FCO",
  Tokyo: "HND",
  "Mexico City": "MEX",
  Marrakech: "RAK",
  Amsterdam: "AMS",
  Lisbon: "LIS",
  Porto: "OPO",
  Barcelona: "BCN",
  Madrid: "MAD",
  Bangkok: "BKK",
  Edinburgh: "EDI",
  "New York": "JFK",
  Warsaw: "WAW",
  Kyiv: "KBP",
  Kiev: "KBP",
  // Expanded catalog
  Dubrovnik: "DBV",
  Lyon: "LYS",
  Marseille: "MRS",
  Nice: "NCE",
  Munich: "MUC",
  Hamburg: "HAM",
  Santorini: "JTR",
  Jakarta: "CGK",
  Venice: "VCE",
  Milan: "MXP",
  Kyoto: "KIX",
  Osaka: "KIX",
  Cancún: "CUN",
  Casablanca: "CMN",
  Funchal: "FNC",
  Seville: "SVQ",
  Valencia: "VLC",
  Mallorca: "PMI",
  "Chiang Mai": "CNX",
  Phuket: "HKT",
  Manchester: "MAN",
  Glasgow: "GLA",
  "Los Angeles": "LAX",
  Miami: "MIA",
  "San Francisco": "SFO",
  Vienna: "VIE",
  Brussels: "BRU",
  Prague: "PRG",
  Copenhagen: "CPH",
  Helsinki: "HEL",
  Budapest: "BUD",
  Reykjavik: "KEF",
  Dublin: "DUB",
  Oslo: "OSL",
  Krakow: "KRK",
  Gdansk: "GDN",
  Stockholm: "ARN",
  Zurich: "ZRH",
  Istanbul: "IST",
  Antalya: "AYT",
  Dubai: "DXB",
  Seoul: "ICN",
  Singapore: "SIN",
  Hanoi: "HAN",
  "Ho Chi Minh City": "SGN",
  Mumbai: "BOM",
  "New Delhi": "DEL",
  Sydney: "SYD",
  Melbourne: "MEL",
  "Rio de Janeiro": "GIG",
  Toronto: "YYZ",
  Vancouver: "YVR",
  "Cape Town": "CPT",
  Cairo: "CAI",
};

export function cityAirportCode(city: string): string {
  const key = city.trim();
  return (
    CITY_AIRPORTS[key] ??
    Object.entries(CITY_AIRPORTS).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1] ??
    ""
  );
}
