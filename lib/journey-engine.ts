import type {
  JourneyOption,
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
  JourneyPreferences,
  JourneySelections,
} from "@/lib/journey-types";
import { PART_PROVIDERS } from "@/lib/providers";

export const MIN_BUDGET = 150;
export const MAX_BUDGET = 50000;
export const DEFAULT_BUDGET = 750;
export const MIN_NIGHTS = 1;
export const MAX_NIGHTS = 30;
export const DEFAULT_NIGHTS = 5;
export const DEFAULT_ORIGIN = "London";

export type CityInfo = {
  country: string;
  city: string;
  blurb: string;
  flightHours: number;
  stayNames: [string, string, string];
  stayAreas: [string, string, string];
  experienceNames: [string, string, string];
  experienceDetails: [string, string, string];
};

const DESTINATIONS: CityInfo[] = [
  {
    country: "Croatia",
    city: "Split",
    blurb: "Diocletian's palace, Adriatic swims and Marjan sunsets.",
    flightHours: 2.7,
    stayNames: ["Varoš room", "Diocletian studio", "Marjan view hotel"],
    stayAreas: ["Varoš", "Old Town", "Marjan"],
    experienceNames: ["Seafood & wine crawl", "Blue Lagoon day trip", "Marjan sunset walk"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + swim", "2h · coastal trail"],
  },
  {
    country: "France",
    city: "Paris",
    blurb: "Bakery mornings, museum afternoons and Seine evenings.",
    flightHours: 1.4,
    stayNames: ["Canal Saint-Martin room", "Le Marais studio", "Saint-Germain hotel"],
    stayAreas: ["Canal Saint-Martin", "Le Marais", "Saint-Germain"],
    experienceNames: ["Bakery & cheese crawl", "Versailles day trip", "Seine sunset cruise"],
    experienceDetails: ["2.5h · six tastings", "Full day · train + palace", "1h · river boat"],
  },
  {
    country: "Germany",
    city: "Berlin",
    blurb: "Street food, gallery courtyards and late-night kiez bars.",
    flightHours: 1.9,
    stayNames: ["Kreuzberg room", "Prenzlauer Berg flat", "Mitte hotel"],
    stayAreas: ["Kreuzberg", "Prenzlauer Berg", "Mitte"],
    experienceNames: ["Street food crawl", "Potsdam day trip", "Spree sunset kayak"],
    experienceDetails: ["2.5h · five stops", "Full day · train + palaces", "2h · river paddle"],
  },
  {
    country: "Greece",
    city: "Athens",
    blurb: "Ancient ruins, rooftop views and long taverna dinners.",
    flightHours: 3.8,
    stayNames: ["Psyrri room", "Plaka studio", "Koukaki rooftop hotel"],
    stayAreas: ["Psyrri", "Plaka", "Koukaki"],
    experienceNames: ["Souvlaki & mezze crawl", "Cape Sounion day trip", "Lycabettus sunset"],
    experienceDetails: ["2.5h · five stops", "Half day · coastal drive", "1.5h · hilltop views"],
  },
  {
    country: "Indonesia",
    city: "Bali",
    blurb: "Rice terraces, surf breaks and clifftop temple sunsets.",
    flightHours: 16,
    stayNames: ["Canggu guesthouse", "Ubud villa", "Uluwatu cliff hotel"],
    stayAreas: ["Canggu", "Ubud", "Uluwatu"],
    experienceNames: ["Warung food crawl", "Nusa Penida day trip", "Uluwatu sunset temple"],
    experienceDetails: ["2.5h · five stops", "Full day · boat + snorkel", "2h · clifftop"],
  },
  {
    country: "Italy",
    city: "Florence",
    blurb: "Renaissance lanes, Tuscan wine and hilltop viewpoints.",
    flightHours: 2.4,
    stayNames: ["Oltrarno room", "Santa Croce studio", "Duomo view hotel"],
    stayAreas: ["Oltrarno", "Santa Croce", "Duomo"],
    experienceNames: ["Tuscan wine tasting", "Chianti day trip", "Piazzale Michelangelo sunset"],
    experienceDetails: ["2h · five pours", "Full day · vineyard tour", "1.5h · sunset walk"],
  },
  {
    country: "Italy",
    city: "Rome",
    blurb: "Ruins, trattorias and gelato on every cobbled corner.",
    flightHours: 2.6,
    stayNames: ["Trastevere room", "Monti loft", "Centro storico hotel"],
    stayAreas: ["Trastevere", "Monti", "Centro Storico"],
    experienceNames: ["Pasta & gelato crawl", "Ostia antica day trip", "Aventine sunset walk"],
    experienceDetails: ["2.5h · six stops", "Half day · train + ruins", "2h · viewpoints"],
  },
  {
    country: "Japan",
    city: "Tokyo",
    blurb: "Neon crossings, quiet shrines and late-night ramen counters.",
    flightHours: 14,
    stayNames: ["Shimokitazawa room", "Asakusa ryokan", "Shinjuku skyline hotel"],
    stayAreas: ["Shimokitazawa", "Asakusa", "Shinjuku"],
    experienceNames: ["Ramen & izakaya crawl", "Hakone day trip", "Shibuya sunset walk"],
    experienceDetails: ["2.5h · four stops", "Full day · ropeway + onsen", "2h · city views"],
  },
  {
    country: "Mexico",
    city: "Mexico City",
    blurb: "Taco stands, leafy colonias and world-class museums.",
    flightHours: 11,
    stayNames: ["Roma room", "Condesa apartment", "Centro hotel"],
    stayAreas: ["Roma", "Condesa", "Centro"],
    experienceNames: ["Taco crawl", "Teotihuacán day trip", "Xochimilco sunset boat"],
    experienceDetails: ["2.5h · five taquerias", "Full day · pyramids", "2h · trajinera"],
  },
  {
    country: "Morocco",
    city: "Marrakech",
    blurb: "Souk colours, riad courtyards and Atlas foothills.",
    flightHours: 3.9,
    stayNames: ["Medina riad room", "Kasbah riad", "Palmeraie hotel"],
    stayAreas: ["Medina", "Kasbah", "Palmeraie"],
    experienceNames: ["Souk street food crawl", "Atlas Mountains day trip", "Agafay sunset camel ride"],
    experienceDetails: ["2.5h · five stops", "Full day · Berber villages", "2h · desert camp"],
  },
  {
    country: "Netherlands",
    city: "Amsterdam",
    blurb: "Canal bridges, brown cafés and easy bike days.",
    flightHours: 1.3,
    stayNames: ["Jordaan room", "De Pijp apartment", "Canal ring hotel"],
    stayAreas: ["Jordaan", "De Pijp", "Canal Ring"],
    experienceNames: ["Stroopwafel & coffee crawl", "Zaanse Schans day trip", "Canal sunset cruise"],
    experienceDetails: ["2h · five stops", "Half day · windmills", "1.5h · open boat"],
  },
  {
    country: "Portugal",
    city: "Lisbon",
    blurb: "Tiled streets, pastel de nata mornings and sunset miradouros.",
    flightHours: 2.6,
    stayNames: ["Baixa private room", "Alfama studio", "Chiado boutique"],
    stayAreas: ["Baixa", "Alfama", "Chiado"],
    experienceNames: ["Pastel de nata crawl", "Sintra day trip", "Sunset sail"],
    experienceDetails: ["2h · six tastings", "Full day · train + palace", "2h · Tagus river"],
  },
  {
    country: "Portugal",
    city: "Porto",
    blurb: "Douro views, azulejo tiles and port cellars.",
    flightHours: 2.4,
    stayNames: ["Bonfim guesthouse", "Ribeira loft", "Cedofeita design flat"],
    stayAreas: ["Bonfim", "Ribeira", "Cedofeita"],
    experienceNames: ["Port wine tasting", "Douro valley trip", "Six bridges cruise"],
    experienceDetails: ["2h · five cellars", "Full day · river cruise", "1h · Douro river"],
  },
  {
    country: "Spain",
    city: "Barcelona",
    blurb: "Gaudí curves, tapas bars and Mediterranean swims.",
    flightHours: 2.2,
    stayNames: ["Gràcia room", "Eixample apartment", "Gothic Quarter hotel"],
    stayAreas: ["Gràcia", "Eixample", "Gothic Quarter"],
    experienceNames: ["Tapas crawl", "Montserrat day trip", "Barceloneta sunset paddle"],
    experienceDetails: ["2.5h · five bars", "Full day · train + monastery", "2h · beach paddle"],
  },
  {
    country: "Spain",
    city: "Madrid",
    blurb: "Late dinners, grand plazas and the Prado.",
    flightHours: 2.5,
    stayNames: ["Malasaña room", "La Latina flat", "Salamanca hotel"],
    stayAreas: ["Malasaña", "La Latina", "Salamanca"],
    experienceNames: ["Tapas & vermouth crawl", "Toledo day trip", "Retiro park picnic"],
    experienceDetails: ["2.5h · four bars", "Full day · high-speed train", "2h · rowboat"],
  },
  {
    country: "Thailand",
    city: "Bangkok",
    blurb: "Night markets, river ferries and golden temples.",
    flightHours: 12,
    stayNames: ["Ari guesthouse", "Riverside inn", "Sukhumvit hotel"],
    stayAreas: ["Ari", "Riverside", "Sukhumvit"],
    experienceNames: ["Street food crawl", "Ayutthaya day trip", "Chao Phraya sunset boat"],
    experienceDetails: ["2.5h · six stalls", "Full day · train + temples", "1.5h · river ferry"],
  },
  {
    country: "United Kingdom",
    city: "Edinburgh",
    blurb: "Old Town closes, castle views and cosy pubs.",
    flightHours: 1.3,
    stayNames: ["Leith room", "Old Town flat", "New Town hotel"],
    stayAreas: ["Leith", "Old Town", "New Town"],
    experienceNames: ["Whisky & pie crawl", "Highlands day trip", "Arthur's Seat sunset"],
    experienceDetails: ["2.5h · five stops", "Full day · lochs + castles", "2h · hill walk"],
  },
  {
    country: "United States",
    city: "New York",
    blurb: "Skyline walks, slice joints and late-night jazz.",
    flightHours: 8,
    stayNames: ["Bushwick room", "West Village apartment", "Midtown hotel"],
    stayAreas: ["Bushwick", "West Village", "Midtown"],
    experienceNames: ["Bagel & pizza crawl", "Storm King day trip", "Brooklyn Bridge sunset walk"],
    experienceDetails: ["2.5h · five stops", "Full day · bus + sculpture park", "2h · skyline views"],
  },
];

export function listCountries(): string[] {
  return [...new Set(DESTINATIONS.map((d) => d.country))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function citiesForCountry(country: string): CityInfo[] {
  return DESTINATIONS.filter((d) => d.country === country);
}

export function findCity(country: string, city: string): CityInfo | undefined {
  const c = country.trim().toLowerCase();
  const cityName = city.trim().toLowerCase();
  return DESTINATIONS.find(
    (d) => d.country.toLowerCase() === c && d.city.toLowerCase() === cityName,
  );
}

export function findCityByCountry(country: string): CityInfo | undefined {
  const c = country.trim().toLowerCase();
  return DESTINATIONS.find((d) => d.country.toLowerCase() === c);
}

/** Finds any catalog city mentioned in free text (used by the offline planner). */
export function findCityMention(text: string): CityInfo | undefined {
  const lower = text.toLowerCase();
  return DESTINATIONS.find((d) => lower.includes(d.city.toLowerCase()));
}

export function getCityInfo(country: string, city: string): CityInfo {
  return (
    findCity(country, city) ?? {
      country: country.trim() || "Your trip",
      city: city.trim() || "Destination",
      blurb: "",
      flightHours: 3,
      stayNames: ["Central room", "Old town studio", "Design hotel"],
      stayAreas: ["Central", "Old town", "Uptown"],
      experienceNames: ["Local food crawl", "Day trip", "Sunset walk"],
      experienceDetails: ["2.5h · five stops", "Full day · guided", "2h · golden hour"],
    }
  );
}

export function clampBudget(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BUDGET;
  return Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, Math.round(value)));
}

export function clampNights(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_NIGHTS;
  return Math.min(MAX_NIGHTS, Math.max(MIN_NIGHTS, Math.round(value)));
}

export function defaultSelections(): JourneySelections {
  return {
    flight: "flex",
    transport: "taxis",
    stay: "mid",
    experience: "food",
    experiences: ["food"],
  };
}

/** Normalises the selected experience ids (supports older plans without `experiences`). */
export function experienceIdsOf(
  selections: Partial<JourneySelections>,
): string[] {
  const list = selections.experiences?.length
    ? selections.experiences
    : selections.experience
      ? [selections.experience]
      : [];
  return [...new Set(list.filter(Boolean))];
}

function roundPrice(value: number) {
  return Math.max(10, Math.round(value / 5) * 5);
}

function formatDuration(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h}h`;
  if (m === 60) return `${h + 1}h`;
  return `${h}h ${m}m`;
}

function titleCase(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

type OptionDef = Omit<JourneyOption, "price"> & { share: number };

type BuildOptions = {
  origin?: string;
  preferences?: JourneyPreferences;
};

/** Builds the four trip parts for a destination, reflecting the traveller's preferences. */
export function buildParts(
  info: CityInfo,
  nights: number,
  budget: number,
  opts: BuildOptions = {},
): JourneyPart[] {
  const safeBudget = clampBudget(budget);
  const safeNights = clampNights(nights);
  const stayShare = Math.min(0.44, Math.max(0.28, 0.24 + safeNights * 0.028));
  const duration = formatDuration(info.flightHours);
  const origin = opts.origin?.trim() || DEFAULT_ORIGIN;
  const prefs = opts.preferences ?? {};

  const flightDefs: OptionDef[] = [
    {
      id: "direct",
      name: "Direct · carry-on",
      detail: `From ${origin} · hand luggage only · ${duration}`,
      tag: "Fastest",
      provider: PART_PROVIDERS.flight[0],
      meta: ["Nonstop", "Hand luggage", "2.1 kg CO₂"],
      share: 0.44,
    },
    {
      id: "flex",
      name: "1 stop · flexible",
      detail: `From ${origin} · free date changes`,
      tag: "Best value",
      provider: PART_PROVIDERS.flight[1],
      meta: ["1 stop", "Free changes", "4.8 ★"],
      share: 0.36,
    },
    {
      id: "comfort",
      name: "Direct · checked bag",
      detail: `From ${origin} · 23kg bag included · ${duration}`,
      tag: "Comfort",
      provider: PART_PROVIDERS.flight[2],
      meta: ["Nonstop", "23kg bag", "Extra legroom"],
      share: 0.49,
    },
  ];

  const pickup = prefs.transportPickup?.trim();
  const dropoff = prefs.transportDropoff?.trim();
  const taxiName = pickup
    ? `Taxi from ${titleCase(pickup)}`
    : "Airport taxi + 2 city rides";
  const taxiDetail = pickup
    ? dropoff
      ? `Pickup at ${titleCase(pickup)} → ${titleCase(dropoff)} · door to door`
      : `Pickup at ${titleCase(pickup)} · door to door, 3 rides`
    : "Door to door, 3 rides";

  const transportDefs: OptionDef[] = [
    {
      id: "taxis",
      name: taxiName,
      detail: taxiDetail,
      tag: "Recommended",
      location: pickup || undefined,
      features: pickup ? [`pickup: ${pickup.toLowerCase()}`] : ["Door to door", "3 rides"],
      provider: PART_PROVIDERS.transport[0],
      meta: ["4.9 ★", "3 min away", "Card in app"],
      share: 0.08,
    },
    {
      id: "transit",
      name: "Metro & tram pass",
      detail: `${safeNights} days, unlimited`,
      tag: "Lowest price",
      provider: PART_PROVIDERS.transport[1],
      features: ["Unlimited rides", "Tap in & go"],
      meta: ["4.6 ★", "Every 4 min"],
      share: 0.04,
    },
    {
      id: "transfer",
      name: "Airport transfer + walks",
      detail: "1 transfer, mostly on foot",
      tag: "Easy",
      provider: PART_PROVIDERS.transport[2],
      features: ["Meet & greet", "Fixed price"],
      meta: ["4.7 ★", "Flight tracked"],
      share: 0.055,
    },
  ];

  const stayFeatureSets: [string[], string[], string[]] = [
    ["free Wi-Fi", "self check-in"],
    ["swimming pool", "free Wi-Fi", "breakfast option"],
    ["swimming pool", "spa", "rooftop view", "breakfast included"],
  ];

  const stayImages = [
    "/demo/stay-baixa.jpg",
    "/demo/stay-alfama.jpg",
    "/demo/stay-chiado.jpg",
  ];
  const stayDefs: OptionDef[] = [
    {
      id: "value",
      name: info.stayNames[0],
      detail: `${info.stayAreas[0]} · ${safeNights} nights`,
      tag: "Lowest price",
      features: stayFeatureSets[0],
      image: stayImages[0],
      provider: PART_PROVIDERS.stay[0],
      meta: ["4.5 ★", "Superhost"],
      share: stayShare * 0.68,
    },
    {
      id: "mid",
      name: info.stayNames[1],
      detail: `${info.stayAreas[1]} · ${safeNights} nights`,
      tag: "Guest favourite",
      features: stayFeatureSets[1],
      image: stayImages[1],
      provider: PART_PROVIDERS.stay[1],
      meta: ["4.8 ★", "Guest favourite"],
      share: stayShare,
    },
    {
      id: "premium",
      name: info.stayNames[2],
      detail: `${info.stayAreas[2]} · ${safeNights} nights`,
      features: stayFeatureSets[2],
      image: stayImages[2],
      provider: PART_PROVIDERS.stay[2],
      meta: ["4.9 ★", "Breakfast incl."],
      share: stayShare * 1.32,
    },
  ];

  const expImages = [
    "/demo/exp-food.jpg",
    "/demo/exp-sintra.jpg",
    "/demo/exp-sail.jpg",
  ];
  const experienceDefs: OptionDef[] = [
    {
      id: "food",
      name: info.experienceNames[0],
      detail: info.experienceDetails[0],
      tag: "Popular",
      image: expImages[0],
      provider: PART_PROVIDERS.experience[0],
      meta: ["4.8 ★", "Free cancellation"],
      share: 0.06,
    },
    {
      id: "daytrip",
      name: info.experienceNames[1],
      detail: info.experienceDetails[1],
      image: expImages[1],
      provider: PART_PROVIDERS.experience[1],
      meta: ["4.7 ★", "Small group"],
      share: 0.095,
    },
    {
      id: "sunset",
      name: info.experienceNames[2],
      detail: info.experienceDetails[2],
      image: expImages[2],
      provider: PART_PROVIDERS.experience[2],
      meta: ["4.9 ★", "Likely to sell out"],
      share: 0.08,
    },
  ];

  // Extra stay option matching requested features (e.g. "with a swimming pool").
  const stayFeatures = (prefs.stayFeatures ?? [])
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  if (stayFeatures.length) {
    const already = stayDefs.some((def) =>
      stayFeatures.every((feature) =>
        (def.features ?? []).some((tag) => tag.toLowerCase().includes(feature)),
      ),
    );
    if (!already) {
      stayDefs.push({
        id: `feature-${slugify(stayFeatures.join("-")) || "stay"}`,
        name: `${info.stayNames[1]} · ${titleCase(stayFeatures[0])}`,
        detail: `${info.stayAreas[1]} · ${safeNights} nights`,
        tag: titleCase(stayFeatures[0]),
        features: stayFeatures,
        image: stayImages[2],
        provider: PART_PROVIDERS.stay[3],
        meta: ["4.9 ★", titleCase(stayFeatures[0])],
        share: stayShare * 1.1,
      });
    }
  }

  // Extra experience matching the traveller's interests (e.g. camels, boats).
  const interests = (prefs.experienceInterests ?? [])
    .map((i) => i.trim().toLowerCase())
    .filter(Boolean);
  for (const interest of interests) {
    const id = `interest-${slugify(interest)}`;
    if (!id || experienceDefs.some((def) => def.id === id)) continue;
    const preset = interestPreset(interest);
    experienceDefs.push({
      id,
      name: preset.name,
      detail: preset.detail,
      tag: "For you",
      features: [interest],
      image: expImages[1],
      provider: PART_PROVIDERS.experience[2],
      meta: ["4.8 ★", "Local host"],
      share: preset.share,
    });
  }

  const price = (defs: OptionDef[]): JourneyOption[] =>
    defs.map(({ share, ...option }) => ({
      ...option,
      price: roundPrice(share * safeBudget),
    }));

  return [
    { key: "flight", label: "Flight", options: price(flightDefs) },
    { key: "transport", label: "Taxi", options: price(transportDefs) },
    { key: "stay", label: "Stay", options: price(stayDefs) },
    { key: "experience", label: "Experience", options: price(experienceDefs) },
  ];
}

function interestPreset(interest: string): {
  name: string;
  detail: string;
  share: number;
} {
  const lower = interest.toLowerCase();
  if (lower.includes("camel")) {
    return { name: "Camel ride & desert sunset", detail: "2h · guided camel trek", share: 0.085 };
  }
  if (lower.includes("boat") || lower.includes("sail") || lower.includes("cruise")) {
    return { name: "Sunset boat cruise", detail: "2h · on the water", share: 0.08 };
  }
  if (lower.includes("wine")) {
    return { name: "Local wine tasting", detail: "2h · five pours", share: 0.075 };
  }
  if (lower.includes("surf")) {
    return { name: "Beginner surf lesson", detail: "2h · board included", share: 0.07 };
  }
  if (lower.includes("hike") || lower.includes("mountain")) {
    return { name: "Guided hill hike", detail: "3h · local guide", share: 0.065 };
  }
  if (lower.includes("museum") || lower.includes("art")) {
    return { name: "Museum & art walk", detail: "2.5h · skip-the-line", share: 0.06 };
  }
  if (lower.includes("food") || lower.includes("eat")) {
    return { name: "Local food crawl", detail: "2.5h · five stops", share: 0.06 };
  }
  if (lower.includes("night") || lower.includes("bar")) {
    return { name: "Rooftop bar crawl", detail: "3h · three bars", share: 0.07 };
  }
  return {
    name: `${titleCase(interest)} experience`,
    detail: "2h · local host",
    share: 0.075,
  };
}

export function priceOf(
  parts: JourneyPart[],
  selections: Partial<JourneySelections>,
  key: JourneyPartKey,
) {
  const part = parts.find((p) => p.key === key);
  if (!part) return 0;
  if (key === "experience") {
    return experienceIdsOf(selections).reduce(
      (sum, id) =>
        sum + (part.options.find((o) => o.id === id)?.price ?? 0),
      0,
    );
  }
  const id = selections[key];
  return part.options.find((o) => o.id === id)?.price ?? 0;
}

export function computeTotal(
  parts: JourneyPart[],
  selections: Partial<JourneySelections>,
) {
  return parts.reduce((sum, part) => sum + priceOf(parts, selections, part.key), 0);
}

/** Keeps a selection valid and fits the total within budget. */
export function fitSelections(
  parts: JourneyPart[],
  budget: number,
  requested: Partial<JourneySelections>,
): JourneySelections {
  const defaults = defaultSelections();
  const selections: JourneySelections = {
    flight: defaults.flight,
    transport: defaults.transport,
    stay: defaults.stay,
    experience: defaults.experience,
    experiences: [...(defaults.experiences ?? [defaults.experience])],
  };
  for (const part of parts) {
    if (part.key === "experience") continue;
    const id = requested[part.key];
    if (id && part.options.some((o) => o.id === id)) {
      selections[part.key] = id;
    }
  }

  // Experiences: keep every valid requested id (at least one).
  const expPart = parts.find((p) => p.key === "experience");
  if (expPart) {
    const valid = experienceIdsOf(requested).filter((id) =>
      expPart.options.some((o) => o.id === id),
    );
    const fallback = expPart.options.some((o) => o.id === defaults.experience)
      ? defaults.experience
      : expPart.options[0]?.id;
    const list = valid.length ? valid : fallback ? [fallback] : [];
    selections.experiences = list;
    selections.experience = list[0] ?? defaults.experience;
  }

  let guard = 0;
  while (computeTotal(parts, selections) > budget && guard++ < 24) {
    // 1. Drop extra experiences (most expensive first) before touching other parts.
    const expIds = selections.experiences ?? [];
    if (expPart && expIds.length > 1) {
      const extras = expIds.slice(1).map((id) => ({
        id,
        price: expPart.options.find((o) => o.id === id)?.price ?? 0,
      }));
      extras.sort((a, b) => b.price - a.price);
      const drop = extras[0];
      if (drop && drop.price > 0) {
        const remaining = expIds.filter((id) => id !== drop.id);
        selections.experiences = remaining;
        selections.experience = remaining[0];
        continue;
      }
    }

    // 2. Otherwise downgrade the priciest pick to its cheapest option.
    let bestKey: JourneyPartKey | null = null;
    let bestId: string | null = null;
    let bestSaving = 0;
    for (const part of parts) {
      if (part.key === "experience") continue;
      const current = priceOf(parts, selections, part.key);
      const cheapest = [...part.options].sort((a, b) => a.price - b.price)[0];
      const saving = current - cheapest.price;
      if (saving > bestSaving) {
        bestSaving = saving;
        bestKey = part.key;
        bestId = cheapest.id;
      }
    }
    if (!bestKey || !bestId) {
      // Last resort: swap the single experience to the cheapest one.
      if (expPart) {
        const currentExp = priceOf(parts, selections, "experience");
        const cheapest = [...expPart.options].sort((a, b) => a.price - b.price)[0];
        if (cheapest && cheapest.price < currentExp) {
          selections.experiences = [cheapest.id];
          selections.experience = cheapest.id;
          continue;
        }
      }
      break;
    }
    selections[bestKey] = bestId;
  }
  return selections;
}

export function defaultSummary(info: CityInfo, nights: number, budget: number) {
  return `A ${nights}-night trip to ${info.city} with flights, local transport, stay and experiences all within your $${budget.toLocaleString("en-US")} budget.`;
}

export function createPlan(
  info: CityInfo,
  nights: number,
  budget: number,
  requested?: Partial<JourneySelections>,
  summary?: string,
  opts: BuildOptions = {},
): JourneyPlan {
  const safeNights = clampNights(nights);
  const safeBudget = clampBudget(budget);
  const origin = opts.origin?.trim() || DEFAULT_ORIGIN;
  const preferences: JourneyPreferences = { ...(opts.preferences ?? {}), origin };
  const parts = buildParts(info, safeNights, safeBudget, { origin, preferences });
  const selections = fitSelections(parts, safeBudget, requested ?? defaultSelections());
  return {
    origin,
    country: info.country,
    city: info.city,
    nights: safeNights,
    budget: safeBudget,
    summary: summary?.trim() || defaultSummary(info, safeNights, safeBudget),
    parts,
    selections,
    preferences,
    total: computeTotal(parts, selections),
    updatedAt: new Date().toISOString(),
  };
}

/** Best option for a part that matches the preferences (e.g. pool, pickup). */
function pickPreferred(
  parts: JourneyPart[],
  prefs: JourneyPreferences,
  current: JourneySelections,
  explicit?: Partial<JourneySelections>,
): Partial<JourneySelections> {
  const next: Partial<JourneySelections> = { ...current };
  const stay = parts.find((p) => p.key === "stay");
  const stayFeatures = (prefs.stayFeatures ?? []).map((f) => f.toLowerCase());
  if (stay && stayFeatures.length && !explicit?.stay) {
    const matches = stay.options.filter((option) =>
      stayFeatures.every((feature) =>
        (option.features ?? []).some((tag) =>
          tag.toLowerCase().includes(feature),
        ),
      ),
    );
    if (matches.length) {
      // Prefer the cheapest matching option that is different from the current one if possible.
      const others = matches.filter((m) => m.id !== current.stay);
      const pool = others.length ? others : matches;
      pool.sort((a, b) => a.price - b.price);
      next.stay = pool[0].id;
    }
  }

  const exp = parts.find((p) => p.key === "experience");
  const interests = prefs.experienceInterests ?? [];
  if (exp && interests.length && !explicit?.experience && !explicit?.experiences) {
    const match = exp.options.find((option) =>
      option.features?.some((f) =>
        interests.some((i) => f.toLowerCase().includes(i.toLowerCase())),
      ),
    );
    if (match) {
      next.experience = match.id;
      next.experiences = [match.id];
    }
  }

  if (!explicit?.transport) {
    if (prefs.transportPickup || prefs.transportMode === "taxi") {
      next.transport = "taxis";
    } else if (prefs.transportMode === "transit") {
      next.transport = "transit";
    } else if (prefs.transportMode === "transfer") {
      next.transport = "transfer";
    }
  }

  if (!explicit?.flight) {
    if (prefs.flightPreference === "cheapest") next.flight = "flex";
    if (prefs.flightPreference === "direct") next.flight = "direct";
    if (prefs.flightPreference === "checked-bag") next.flight = "comfort";
    if (prefs.flightPreference === "flexible") next.flight = "flex";
  }

  return next;
}

export type PlanChanges = {
  country?: string;
  city?: string;
  nights?: number;
  budget?: number;
  origin?: string;
  selections?: Partial<JourneySelections>;
  preferences?: Partial<JourneyPreferences>;
  /** Reset preferences that were explicitly cleared */
  summary?: string;
  note?: string;
};

/** Applies any chat/tool request to a plan while keeping every price within budget. */
export function applyChanges(
  plan: JourneyPlan,
  changes: PlanChanges,
): JourneyPlan {
  const currentInfo = getCityInfo(plan.country, plan.city);
  const nextInfo =
    changes.city || changes.country
      ? findCity(changes.country ?? plan.country, changes.city ?? plan.city) ??
        (changes.country && !changes.city
          ? findCityByCountry(changes.country) ?? currentInfo
          : getCityInfo(changes.country ?? plan.country, changes.city ?? plan.city))
      : currentInfo;

  const destinationChanged =
    nextInfo.city.toLowerCase() !== plan.city.toLowerCase() ||
    nextInfo.country.toLowerCase() !== plan.country.toLowerCase();

  const nights = clampNights(changes.nights ?? plan.nights);
  const budget = clampBudget(changes.budget ?? plan.budget);
  const origin = (changes.origin ?? plan.origin ?? plan.preferences.origin ?? DEFAULT_ORIGIN).trim();

  const mergedPreferences: JourneyPreferences = {
    ...plan.preferences,
    ...(changes.preferences ?? {}),
    origin,
  };
  // Destination change resets destination-specific preferences that weren't re-requested.
  if (destinationChanged) {
    mergedPreferences.stayFeatures = changes.preferences?.stayFeatures;
    mergedPreferences.experienceInterests = changes.preferences?.experienceInterests;
    mergedPreferences.transportPickup = changes.preferences?.transportPickup;
    mergedPreferences.transportDropoff = changes.preferences?.transportDropoff;
    mergedPreferences.transportMode = changes.preferences?.transportMode;
    mergedPreferences.flightPreference = changes.preferences?.flightPreference;
  }

  const parts = buildParts(nextInfo, nights, budget, {
    origin,
    preferences: mergedPreferences,
  });

  const baseExperiences = destinationChanged
    ? [...(defaultSelections().experiences ?? ["food"])]
    : experienceIdsOf(plan.selections);
  const incomingSelections = changes.selections ?? {};
  const mergedExperiences = incomingSelections.experiences
    ? [...incomingSelections.experiences]
    : incomingSelections.experience
      ? [incomingSelections.experience]
      : baseExperiences;

  let requested: Partial<JourneySelections> = destinationChanged
    ? { ...defaultSelections() }
    : {
        ...plan.selections,
        ...incomingSelections,
        experiences: mergedExperiences,
        experience: mergedExperiences[0] ?? plan.selections.experience,
      };

  requested = pickPreferred(
    parts,
    mergedPreferences,
    requested as JourneySelections,
    changes.selections,
  );
  // Keep the primary experience and the multi-select list in sync after prefs.
  if (requested.experiences?.length) {
    requested.experience = requested.experiences[0];
  } else if (requested.experience) {
    requested.experiences = [requested.experience];
  }

  // "other stays" / feature requests: if the currently selected option already matches
  // and another matching option exists, prefer switching when explicitly asked.
  const stayFeatures = (mergedPreferences.stayFeatures ?? []).map((f) =>
    f.toLowerCase(),
  );
  if (stayFeatures.length && !changes.selections?.stay) {
    const stayPart = parts.find((p) => p.key === "stay");
    if (stayPart) {
      const matching = stayPart.options
        .filter((option) =>
          stayFeatures.every((feature) =>
            (option.features ?? []).some((tag) =>
              tag.toLowerCase().includes(feature),
            ),
          ),
        )
        .sort((a, b) => a.price - b.price);
      const currentHasAll = matching.some((m) => m.id === requested.stay);
      if (matching.length && !currentHasAll) requested.stay = matching[0].id;
    }
  }

  const selections = fitSelections(parts, budget, requested);
  const summary =
    changes.summary?.trim() ||
    changes.note?.trim() ||
    (destinationChanged || nights !== plan.nights || budget !== plan.budget
      ? defaultSummary(nextInfo, nights, budget)
      : plan.summary);

  return {
    origin,
    country: nextInfo.country,
    city: nextInfo.city,
    nights,
    budget,
    summary,
    parts,
    selections,
    preferences: mergedPreferences,
    total: computeTotal(parts, selections),
    updatedAt: new Date().toISOString(),
  };
}

export function selectedOptions(plan: JourneyPlan): Array<{
  category: string;
  name: string;
  price: number;
  detail: string;
}> {
  return plan.parts.map((part) => {
    if (part.key === "experience") {
      const chosen = experienceIdsOf(plan.selections)
        .map((id) => part.options.find((o) => o.id === id))
        .filter((o): o is JourneyOption => Boolean(o));
      return {
        category: part.label,
        name: chosen.map((o) => o.name).join(" + ") || part.options[0]?.name || "",
        price: chosen.reduce((sum, o) => sum + o.price, 0),
        detail: chosen.map((o) => o.detail).join(" · "),
      };
    }
    const option =
      part.options.find((o) => o.id === plan.selections[part.key]) ??
      part.options[0];
    return {
      category: part.label,
      name: option?.name ?? "",
      price: option?.price ?? 0,
      detail: option?.detail ?? "",
    };
  });
}
