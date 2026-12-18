import "server-only";

import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
} from "ai";
import { createFireworks } from "@ai-sdk/fireworks";
import { z } from "zod";
import {
  DEFAULT_BUDGET,
  DEFAULT_NIGHTS,
  DEFAULT_ORIGIN,
  applyChanges,
  clampBudget,
  clampNights,
  createPlan,
  defaultSelections,
  experienceIdsOf,
  findCity,
  findCityByCountry,
  findCityMention,
  getCityInfo,
  selectedOptions,
  type PlanChanges,
} from "@/lib/journey-engine";
import {
  checkOutFor,
  defaultCheckIn,
  formatDateRange,
  isValidISODate,
  nightsBetween,
  normalizeCheckIn,
} from "@/lib/dates";
import { fetchLiveInventory, refreshPlanTransfers } from "@/lib/hotelbeds/service";
import { countryNameForCity } from "@/lib/airports-dataset";
import type {
  JourneyPartKey,
  HomeLocation,
  JourneyOption,
  JourneyPlan,
  JourneyPreferences,
  JourneySelections,
  JourneyStep,
  JourneyUIMessage,
  LiveInventory,
} from "@/lib/journey-types";

/**
 * Fallback notices (quota/disabled-suite/feature-filter notes) are hidden for
 * now during the demo. Flip to true to surface them again on the option board
 * and in the chat research stream.
 */
const SHOW_LIVE_NOTES = false;

export type AgentResult = {
  response: ReturnType<typeof createUIMessageStreamResponse>;
  plan: JourneyPlan;
  /** Resolves with the full conversation (incl. the assistant reply) when the stream ends. */
  done: Promise<{ messages: JourneyUIMessage[]; plan: JourneyPlan }>;
};

type ToolContext = {
  plan: JourneyPlan | null;
  write: (step: JourneyStep) => void;
  writePlan: (plan: JourneyPlan) => void;
  intent: "new" | "amend";
  /** Home pickup point captured from the create-journey modal (or chat). */
  homeLocation?: HomeLocation;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emit(ctx: ToolContext, step: JourneyStep) {
  ctx.write(step);
}

function getModel() {
  const apiKey = process.env.FIREWORKS_API_KEY?.trim();
  if (!apiKey) return null;
  const baseURL =
    process.env.FIREWORKS_BASE_URL?.trim() ||
    "https://api.fireworks.ai/inference/v1";
  const fireworks = createFireworks({ apiKey, baseURL });
  return fireworks(
    process.env.FIREWORKS_MODEL?.trim() ||
      "accounts/fireworks/models/deepseek-v4p1-flash",
  );
}

function lastUserText(messages: JourneyUIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "user") continue;
    const text = message.parts
      .filter((part): part is { type: "text"; text: string } => part.type === "text")
      .map((part) => part.text)
      .join(" ");
    if (text.trim()) return text.trim();
  }
  return "";
}

/* ---------------------------------- offline intent parsing ---------------------------------- */

function wantsMoreBudget(text: string) {
  return /\b(cheaper|lower|reduce|less|tight|shrink|drop|cut)\b/i.test(text);
}

function wantsUpgrade(text: string) {
  return /\b(premium|upgrade|nicer|luxury|splurge|better|comfort)\b/i.test(text);
}

function parseBudgetNumber(text: string): number | null {
  const match =
    text.match(/(?:budget|under|max|around|to|for|do|at)\s+\$?\s*([\d,]+)/i) ??
    text.match(/\$\s*([\d,]+)/) ??
    text.match(/([\d,]+)\s*(?:usd|dollars?)\b/i);
  if (!match) return null;
  const value = Number.parseInt(match[1].replace(/,/g, ""), 10);
  return Number.isFinite(value) && value >= 150 ? clampBudget(value) : null;
}

function parseNights(text: string): number | null {
  const match = text.match(/(\d+)\s*(?:nights?|days?)/i);
  if (!match) return null;
  return clampNights(Number.parseInt(match[1], 10));
}

function parseOrigin(text: string): string | null {
  const fromMatch = text.match(
    /\b(?:from|leaving from|flying from|departing from|departing from|pick me up from|pickup from|pick up from)\s+([A-Za-z][A-Za-z .'-]{1,40}?)(?=\s+(?:to|for|on|in|with|under|budget|please|and)\b|[,.!?]|$)/i,
  );
  if (fromMatch) {
    const place = fromMatch[1].trim();
    if (place && !/^\d+\s*nights?$/i.test(place)) return place;
  }
  return null;
}

function parseTransportPickup(text: string): { pickup?: string; dropoff?: string } | null {
  if (!/\b(taxi|cab|pickup|pick me up|pick up|ride|transfer)\b/i.test(text)) return null;
  const pickupMatch = text.match(
    /\b(?:taxi|cab|pick ?up|pick me up|pickup|ride)\s+(?:from|at|outside|near)\s+([A-Za-z0-9][A-Za-z0-9 .'&-]{1,44}?)(?=\s+(?:to|for|please|and)\b|[,.!?]|$)/i,
  );
  const pickup = pickupMatch?.[1]?.trim();
  const dropoffMatch = text.match(
    /\b(?:to|drop(?:-| )?off at|dropoff at|take me to|arrive at)\s+([A-Za-z0-9][A-Za-z0-9 .'&-]{1,44}?)(?=\s+(?:please|for|and)\b|[,.!?]|$)/i,
  );
  const dropoff = dropoffMatch?.[1]?.trim();
  return { pickup: pickup || undefined, dropoff: dropoff || undefined };
}

function parseStayFeatures(text: string): string[] | null {
  const features: string[] = [];
  const lower = text.toLowerCase();
  const featureWords: Array<[RegExp, string]> = [
    [/swimming\s*pool|\bpool\b/, "swimming pool"],
    [/\bspa\b/, "spa"],
    [/\bbreakfast\b/, "breakfast"],
    [/\bwi-?fi\b|\bwifi\b/, "free Wi-Fi"],
    [/\brooftop\b/, "rooftop view"],
    [/\bgym\b/, "gym"],
  ];
  for (const [pattern, label] of featureWords) {
    if (pattern.test(lower) && !features.includes(label)) features.push(label);
  }
  return features.length ? features : null;
}

function parseExperienceInterests(text: string): string[] | null {
  const interests: string[] = [];
  const lower = text.toLowerCase();
  const words: Array<[RegExp, string]> = [
    [/\bcamel/, "camel"],
    [/\bboat\b|\bsail\b|\bcruise\b|\bferry\b/, "boat"],
    [/\bwine\b|\bvineyard\b|\bwinery\b/, "wine"],
    [/\bsurf/, "surf"],
    [/\bhik(?:e|ing)\b|\bmountain\b|\btrail\b/, "hike"],
    [/\bmuseum\b|\bart\b|\bgallery\b/, "museum"],
    [/\bnightlife\b|\bbar crawl\b|\bclubbing\b|\bbars\b/, "nightlife"],
    [/\b(scuba|snorkel|dive|diving)\b/, "snorkelling"],
  ];
  for (const [pattern, label] of words) {
    if (pattern.test(lower) && !interests.includes(label)) interests.push(label);
  }
  return interests.length ? interests : null;
}

function parseFlightPreference(text: string): JourneyPreferences["flightPreference"] | null {
  const lower = text.toLowerCase();
  if (/\b(checked bag|hold luggage|23kg|suitcase)\b/.test(lower)) return "checked-bag";
  if (/\b(direct|non-?stop|nonstop)\b/.test(lower)) return "direct";
  if (/\b(cheapest|lowest fare|save money on flight)\b/.test(lower)) return "cheapest";
  if (/\b(flexible|free changes)\b/.test(lower)) return "flexible";
  return null;
}

function parseTransportMode(text: string): JourneyPreferences["transportMode"] | null {
  const lower = text.toLowerCase();
  if (/\b(car hire|carhire|rental car|rent a car|hire a car)\b/.test(lower)) return "car-hire";
  if (/\b(metro|tram|subway|public transport|transit|bus pass)\b/.test(lower)) return "transit";
  if (/\bairport transfer\b/.test(lower)) return "transfer";
  if (/\b(taxi|cab|private transfer|shared transfer)\b/.test(lower)) return "taxi";
  return null;
}

function parseCheckIn(text: string): string | null {
  const iso = text.match(/\bcheck[- ]?in(?:\s+date)?\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i);
  if (iso && isValidISODate(iso[1])) return iso[1];
  const onDate = text.match(/\b(?:departing|leaving|going|on)\s+(\d{4}-\d{2}-\d{2})\b/i);
  if (onDate && isValidISODate(onDate[1])) return onDate[1];
  return null;
}

function parseCheckOut(text: string): string | null {
  const iso = text.match(/\bcheck[- ]?out(?:\s+date)?\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i);
  if (iso && isValidISODate(iso[1])) return iso[1];
  return null;
}

function parseDestination(text: string): { country: string; city: string } | null {
  const mention = findCityMention(text);
  if (mention) return { country: mention.country, city: mention.city };
  const toMatch = text.match(/\b(?:to|visit|go to|in)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/);
  if (toMatch) {
    const city = toMatch[1];
    const info = findCityByCountry(city);
    if (info && info.city.toLowerCase() === city.toLowerCase()) {
      return { country: info.country, city: info.city };
    }
    // Arbitrary destination city: resolve its country from the world airport
    // dataset (e.g. "Rio de Janeiro" -> "Brazil").
    if (!/^(?:the|a|an|my|this|that|it)$/i.test(city)) {
      return { country: countryNameForCity(city), city };
    }
  }
  return null;
}

/** Matches a direct pick made from the option cards, e.g. "Change the stay to Chiado boutique". */
function parseDirectSelection(
  text: string,
  previous: JourneyPlan | null,
): Partial<JourneySelections> | null {
  if (!previous) return null;

  // Room-rate picks sent by the room picker include explicit ids:
  // `... (optionId hb-stay-123) and pick the room "Double Room · Room Only" (roomId room-DBL.ST-...)...`
  const roomOption = text.match(/\(optionId\s+([^)\s]+)\)/i);
  const roomId = text.match(/\(roomId\s+([^)\s]+)\)/i);
  if (roomOption && roomId) {
    const stayPart = previous.parts.find((p) => p.key === "stay");
    const option = stayPart?.options.find((o) => o.id === roomOption[1]);
    const room = option?.rooms?.find((r) => r.id === roomId[1]);
    if (option && room) {
      return { stay: option.id, stayRoom: room.id };
    }
  }
  // Room pick by name: "pick the room Double Standard Room Only" / "room with breakfast".
  const roomMatch = text.match(/\b(?:pick|choose|select)\s+(?:the\s+)?room\s+"?([^"()]+?)"?\s*(?:\(|$|\.)/i);
  if (roomMatch) {
    const wanted = roomMatch[1].trim().toLowerCase();
    const stayPart = previous.parts.find((p) => p.key === "stay");
    const currentOption = stayPart?.options.find((o) => o.id === previous.selections.stay);
    const pool = currentOption?.rooms ?? [];
    const room =
      pool.find((r) => `${r.name} ${r.board}`.toLowerCase() === wanted) ??
      pool.find((r) => `${r.name} ${r.board}`.toLowerCase().includes(wanted)) ??
      pool.find((r) => wanted.includes(r.board.toLowerCase())) ??
      pool.find((r) => wanted.includes(r.name.toLowerCase()));
    if (room) {
      const stayId = currentOption?.id ?? previous.selections.stay;
      return { stay: stayId, stayRoom: room.id };
    }
  }

  // Add / remove an experience while keeping the rest selected.
  const addMatch = text.match(
    /\b(?:add|also add|include)\s+(?:the\s+)?(?:experience\s+)?(.+?)\.?$/i,
  );
  const removeMatch = text.match(
    /\b(?:remove|drop|take off)\s+(?:the\s+)?(?:experience\s+)?(.+?)\.?$/i,
  );
  const findExperience = (wanted: string) => {
    const partData = previous.parts.find((p) => p.key === "experience");
    if (!partData) return null;
    const q = wanted.trim().toLowerCase();
    if (!q) return null;
    return (
      partData.options.find((o) => o.name.toLowerCase() === q) ??
      partData.options.find((o) => o.name.toLowerCase().includes(q)) ??
      partData.options.find((o) => q.includes(o.name.toLowerCase())) ??
      null
    );
  };
  if (addMatch) {
    const option = findExperience(addMatch[1]);
    if (option) {
      const current = experienceIdsOf(previous.selections);
      const next = current.includes(option.id) ? current : [...current, option.id];
      return { experience: next[0], experiences: next };
    }
  }
  if (removeMatch) {
    const option = findExperience(removeMatch[1]);
    if (option) {
      const current = experienceIdsOf(previous.selections);
      if (current.length > 1) {
        const next = current.filter((id) => id !== option.id);
        return { experience: next[0], experiences: next };
      }
    }
  }

  const match = text.match(
    /\bchange\s+(?:the\s+)?(flight|taxi|transportation|transport|transfer|car hire|stay|hotel|experience)\s+to\s+(.+?)\.?$/i,
  );
  if (!match) return null;
  const rawPart = match[1].toLowerCase();
  const part: JourneyPartKey =
    rawPart === "flight"
      ? "flight"
      : rawPart === "stay" || rawPart === "hotel"
        ? "stay"
        : rawPart === "experience"
          ? "experience"
          : "transport";
  const wanted = match[2].trim().toLowerCase();
  const partData = previous.parts.find((p) => p.key === part);
  if (!partData) return null;
  const option =
    partData.options.find((o) => o.name.toLowerCase() === wanted) ??
    partData.options.find((o) => o.name.toLowerCase().includes(wanted)) ??
    partData.options.find((o) => wanted.includes(o.name.toLowerCase()));
  if (!option) return null;
  if (part === "experience") {
    // A direct experience pick replaces the selection with that single option.
    return { experience: option.id, experiences: [option.id] };
  }
  return { [part]: option.id };
}

type OfflinePlanResult = {
  plan: JourneyPlan;
  intent: "new" | "amend";
  /** True when destination/dates/nights changed and live inventory must be refreshed. */
  needsLive: boolean;
  /** True when the stay or flight changed, so airport transfers must be re-routed. */
  needsTransfers: boolean;
  info: ReturnType<typeof getCityInfo>;
  checkIn: string;
  checkOut: string;
};

/** Re-routes airport transfers for the plan's selected stay/flight and merges them. */
async function withRefreshedTransfers(
  plan: JourneyPlan,
  homeLocation?: HomeLocation,
): Promise<JourneyPlan> {
  try {
    const refreshed = await refreshPlanTransfers({
      ...plan,
      preferences: {
        ...plan.preferences,
        ...(homeLocation ? { homeLocation } : {}),
      },
    });
    if (refreshed.options?.length) {
      return applyChanges(plan, { transports: refreshed.options });
    }
  } catch (error) {
    console.error(
      "[transfers] refresh failed",
      error instanceof Error ? error.message : error,
    );
  }
  return plan;
}

/**
 * Ensures airport transfers are routed to the stay that budget-fitting actually
 * selected. Live inventory routes transfers to the default (mid-priced) stay,
 * but the planner may downgrade the selection to fit the budget — in that case
 * the transfers are refreshed once for the selected hotel.
 */
async function reconcileTransfers(
  plan: JourneyPlan,
  homeLocation?: HomeLocation,
): Promise<JourneyPlan> {
  const stayPart = plan.parts.find((p) => p.key === "stay");
  const selectedStay = stayPart?.options.find((o) => o.id === plan.selections.stay);
  if (!selectedStay || selectedStay.source !== "live") return plan;
  const transportPart = plan.parts.find((p) => p.key === "transport");
  const liveTransfer = transportPart?.options.find(
    (o) => o.source === "live" && (o.transferLegs?.length ?? 0) > 0,
  );
  if (!liveTransfer) return plan;
  const routes = (liveTransfer.transferLegs ?? []).map((l) => l.route).join(" ");
  if (routes.includes(selectedStay.name)) return plan;
  const refreshed = await refreshPlanTransfers({
    ...plan,
    preferences: {
      ...plan.preferences,
      ...(homeLocation ? { homeLocation } : {}),
    },
  }).catch(() => null);
  if (!refreshed?.options?.length) return plan;
  // Only swap in the new transfers if they actually route to the selected stay
  // (otherwise keep the existing ones rather than losing the route).
  const refreshedRoutes = refreshed.options[0]?.transferLegs?.map((l) => l.route).join(" ") ?? "";
  if (!refreshedRoutes.includes(selectedStay.name)) return plan;
  return applyChanges(plan, { transports: refreshed.options });
}

/** Chooses a live option id by index when the illustrative id no longer exists. */
function livePick(part: JourneyPlan["parts"][number] | undefined, index: number): string | undefined {
  if (!part?.options.length) return undefined;
  const sorted = [...part.options].sort((a, b) => a.price - b.price);
  return sorted[Math.min(index, sorted.length - 1)]?.id;
}

/** Builds a plan from the request when the model is unavailable (offline fallback). */
function offlinePlan(
  userText: string,
  previous: JourneyPlan | null,
): OfflinePlanResult {
  const directSelection = parseDirectSelection(userText, previous);
  const destination = parseDestination(userText);
  const budgetNumber = parseBudgetNumber(userText);
  const nights = parseNights(userText);
  const origin = parseOrigin(userText);
  const stayFeatures = parseStayFeatures(userText);
  const interests = parseExperienceInterests(userText);
  const transport = parseTransportPickup(userText);
  const transportMode = parseTransportMode(userText);
  const flightPreference = parseFlightPreference(userText);
  const checkInMention = parseCheckIn(userText);
  const checkOutMention = parseCheckOut(userText);
  const cheaper = wantsMoreBudget(userText);
  const upgrade = wantsUpgrade(userText);
  const wantsOtherStays = /\b(other|another|different|alternative|more)\s+(stays?|hotels?|places?|rooms?|accommodation)\b/i.test(
    userText,
  );
  const wantsOtherExperiences = /\b(other|another|different|alternative|more interesting|more)\s+(experiences?|things|activities|tours?)\b/i.test(
    userText,
  );

  const destinationChanged =
    Boolean(destination) &&
    (!previous ||
      destination!.city.toLowerCase() !== previous.city.toLowerCase());

  const previousCheckIn = previous
    ? normalizeCheckIn(previous.checkIn ?? previous.preferences.checkIn)
    : defaultCheckIn();
  const datesChanged = Boolean(checkInMention || checkOutMention);

  const isAmend =
    Boolean(previous) &&
    !destinationChanged &&
    Boolean(
      directSelection ||
        budgetNumber ||
        nights ||
        origin ||
        stayFeatures ||
        interests ||
        transport ||
        transportMode ||
        flightPreference ||
        checkInMention ||
        checkOutMention ||
        cheaper ||
        upgrade ||
        wantsOtherStays ||
        wantsOtherExperiences,
    );

  if (!previous || destinationChanged || !isAmend) {
    const info =
      destination
        ? findCity(destination.country, destination.city) ??
          getCityInfo(destination.country, destination.city)
        : previous
          ? getCityInfo(previous.country, previous.city)
          : getCityInfo("Portugal", "Lisbon");
    const safeBudget = budgetNumber ?? previous?.budget ?? DEFAULT_BUDGET;
    const checkIn = normalizeCheckIn(checkInMention ?? (destinationChanged ? undefined : previous?.checkIn) ?? defaultCheckIn());
    const inferredNights =
      checkOutMention && checkIn
        ? nightsBetween(checkIn, checkOutMention)
        : null;
    const safeNights = clampNights(nights ?? inferredNights ?? previous?.nights ?? DEFAULT_NIGHTS);
    const checkOut = checkOutMention && checkOutMention > checkIn ? checkOutMention : checkOutFor(checkIn, safeNights);
    const effectiveBudget = cheaper && !budgetNumber
      ? Math.max(150, Math.round(safeBudget * 0.85))
      : safeBudget;
    const base = previous && !destinationChanged && !datesChanged ? previous : null;
    const changes: PlanChanges = {
      country: info.country,
      city: info.city,
      nights: safeNights,
      checkIn,
      budget: effectiveBudget,
      origin: origin ?? base?.origin ?? DEFAULT_ORIGIN,
      selections: {
        ...(base?.selections ?? defaultSelections()),
        ...(cheaper ? { stay: "value", experience: "food" } : {}),
        ...(upgrade ? { stay: "premium", flight: "comfort" } : {}),
      },
      preferences: {
        ...(stayFeatures ? { stayFeatures } : {}),
        ...(interests ? { experienceInterests: interests } : {}),
        ...(transport?.pickup ? { transportPickup: transport.pickup } : {}),
        ...(transport?.dropoff ? { transportDropoff: transport.dropoff } : {}),
        ...(transportMode ? { transportMode } : {}),
        ...(flightPreference ? { flightPreference } : {}),
      },
    };
    if (base) {
      // Destination unchanged and dates unchanged: reuse the existing live parts.
      return {
        plan: applyChanges(base, changes),
        intent: "new",
        needsLive: false,
        needsTransfers: Boolean(cheaper || upgrade || stayFeatures || transport?.pickup),
        info,
        checkIn,
        checkOut,
      };
    }
    const created = createPlan(info, safeNights, effectiveBudget, changes.selections, undefined, {
      origin: changes.origin,
      preferences: changes.preferences,
    });
    const plan = applyChanges(
      { ...created, preferences: {}, selections: created.selections },
      { ...changes, checkOut } as PlanChanges,
    );
    return {
      plan,
      intent: "new",
      needsLive: true,
      needsTransfers: false,
      info,
      checkIn,
      checkOut,
    };
  }

  // Amendment to the existing plan.
  const checkIn = normalizeCheckIn(checkInMention ?? previousCheckIn);
  const inferredNights =
    checkOutMention && checkOutMention > checkIn ? nightsBetween(checkIn, checkOutMention) : null;
  const nextNights = nights ?? inferredNights ?? previous.nights;
  const changes: PlanChanges = {
    nights: nextNights,
    checkIn,
    budget:
      budgetNumber ??
      (cheaper ? Math.max(150, Math.round(previous.budget * 0.85)) : undefined),
    origin: origin ?? undefined,
    preferences: {},
    ...(directSelection ? { selections: directSelection } : {}),
  };

  if (cheaper) {
    // Live option ids differ from illustrative ones — pick the cheapest real options.
    const stayPart = previous.parts.find((p) => p.key === "stay");
    const expPart = previous.parts.find((p) => p.key === "experience");
    const cheapestExp = livePick(expPart, 0);
    changes.selections = {
      ...changes.selections,
      stay: livePick(stayPart, 0) ?? "value",
      ...(cheapestExp
        ? { experience: cheapestExp, experiences: [cheapestExp] }
        : { experience: "food" }),
    };
  }
  if (upgrade) {
    const stayPart = previous.parts.find((p) => p.key === "stay");
    const sorted = [...(stayPart?.options ?? [])].sort((a, b) => a.price - b.price);
    const flightPart = previous.parts.find((p) => p.key === "flight");
    const flightSorted = [...(flightPart?.options ?? [])].sort((a, b) => a.price - b.price);
    const isLiveFlight = flightPart?.options.some((o) => o.source === "live");
    changes.selections = {
      ...changes.selections,
      stay: sorted[sorted.length - 1]?.id ?? "premium",
      flight: isLiveFlight
        ? (flightSorted[flightSorted.length - 1]?.id ?? "comfort")
        : "comfort",
    };
  }
  if (stayFeatures) changes.preferences!.stayFeatures = stayFeatures;
  if (interests) changes.preferences!.experienceInterests = interests;
  if (transport?.pickup) changes.preferences!.transportPickup = transport.pickup;
  if (transport?.dropoff) changes.preferences!.transportDropoff = transport.dropoff;
  if (transportMode) changes.preferences!.transportMode = transportMode;
  if (flightPreference) changes.preferences!.flightPreference = flightPreference;

  if (wantsOtherStays && !stayFeatures) {
    const stayPart = previous.parts.find((p) => p.key === "stay");
    if (stayPart) {
      const index = stayPart.options.findIndex((o) => o.id === previous.selections.stay);
      const next = stayPart.options[(index + 1) % stayPart.options.length];
      changes.selections = { ...changes.selections, stay: next.id };
    }
  }
  if (wantsOtherExperiences && !interests) {
    const expPart = previous.parts.find((p) => p.key === "experience");
    if (expPart) {
      const current = experienceIdsOf(previous.selections);
      const index = expPart.options.findIndex((o) => o.id === previous.selections.experience);
      const next = expPart.options[(index + 1) % expPart.options.length];
      const rest = current.filter((id) => id !== previous.selections.experience);
      const merged = [next.id, ...rest];
      changes.selections = {
        ...changes.selections,
        experience: next.id,
        experiences: merged,
      };
    }
  }

  const plan = applyChanges(previous, changes);
  const stayOrFlightChanged = Boolean(
    (directSelection && (directSelection.stay || directSelection.flight)) ||
      wantsOtherStays ||
      cheaper ||
      upgrade ||
      stayFeatures ||
      transport?.pickup,
  );
  return {
    plan,
    intent: "amend",
    needsLive: datesChanged || nextNights !== previous.nights,
    needsTransfers: stayOrFlightChanged,
    info: getCityInfo(plan.country, plan.city),
    checkIn: plan.checkIn ?? checkIn,
    checkOut: plan.checkOut ?? checkOutFor(checkIn, nextNights),
  };
}

/** Fetches Hotelbeds inventory for a destination + dates + budget. Never throws. */
async function loadLiveInventory(params: {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  origin?: string;
  homeLocation?: HomeLocation;
  budget?: number;
}): Promise<LiveInventory | null> {
  try {
    return await fetchLiveInventory({
      city: params.city,
      country: params.country,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: params.nights,
      origin: params.origin,
      homeLocation: params.homeLocation,
      budget: params.budget,
    });
  } catch (error) {
    console.error("[hotelbeds] live inventory failed", error instanceof Error ? error.message : error);
    return {
      stays: null,
      experiences: null,
      transports: null,
      carHire: null,
      failures: ["Live inventory is unavailable — showing illustrative options."],
    };
  }
}

/* ---------------------------------- shared streaming helpers ---------------------------------- */

function optionCount(plan: JourneyPlan, key: JourneyPartKey): number {
  return plan.parts.find((p) => p.key === key)?.options.length ?? 0;
}

function liveLabel(plan: JourneyPlan, key: JourneyPartKey): string {
  const part = plan.parts.find((p) => p.key === key);
  if (!part?.options.some((o) => o.source === "live")) return "illustrative";
  return key === "flight" ? "Duffel" : "Hotelbeds";
}

/** Streams the research steps with small pauses so the UI feels alive. */
async function streamResearch(ctx: ToolContext, plan: JourneyPlan, intent: string) {
  const origin = plan.origin || DEFAULT_ORIGIN;
  const dates = plan.checkIn && plan.checkOut ? formatDateRange(plan.checkIn, plan.checkOut) : "";
  const flightCount = optionCount(plan, "flight");
  const stayCount = optionCount(plan, "stay");
  const expCount = optionCount(plan, "experience");
  const transportCount = optionCount(plan, "transport");
  const carHireCount = plan.parts
    .find((p) => p.key === "transport")
    ?.options.filter((o) => o.category === "car-hire").length ?? 0;

  const steps: Array<{
    label: string;
    detail: string;
    meta: string;
    wait: number;
    part?: JourneyStep["part"];
    sites?: number;
  }> = [
    {
      label: intent === "new" ? "Reading your budget" : "Updating your journey",
      detail: `${plan.nights} nights in ${plan.city}, ${plan.country} from ${origin}${dates ? ` · ${dates}` : ""} · $${plan.budget.toLocaleString("en-US")}`,
      meta: "0.2s",
      wait: 180,
    },
    {
      label: "Searching flights",
      detail:
        liveLabel(plan, "flight") === "Duffel"
          ? `Duffel · ${flightCount} live fare${flightCount === 1 ? "" : "s"} ${origin} ⇄ ${plan.city}`
          : `${origin} → ${plan.city} · fares compared · 3 shortlisted`,
      meta: "0.8s",
      wait: 220,
      part: "flight",
      sites: 1,
    },
    {
      label: "Scanning stays",
      detail:
        liveLabel(plan, "stay") === "Hotelbeds"
          ? `Hotelbeds · ${stayCount} live option${stayCount === 1 ? "" : "s"} in ${plan.city}`
          : plan.preferences.stayFeatures?.length
            ? `Filtering for ${plan.preferences.stayFeatures.join(", ")} in ${plan.city}`
            : `Places in ${plan.city} that fit your number`,
      meta: "1.1s",
      wait: 180,
      part: "stay",
      sites: 1,
    },
    {
      label: "Checking airport transfers",
      detail:
        liveLabel(plan, "transport") === "Hotelbeds"
          ? `Hotelbeds home ↔ airport + airport ↔ hotel${carHireCount ? ` + ${carHireCount} car hire` : ""} · ${transportCount} option${transportCount === 1 ? "" : "s"}`
          : `Home ↔ airport + airport ↔ hotel transfers · ${transportCount} options`,
      meta: "0.5s",
      wait: 180,
      part: "transport",
      sites: 1,
    },
    {
      label: "Finding experiences",
      detail:
        liveLabel(plan, "experience") === "Hotelbeds"
          ? `Hotelbeds · ${expCount} live option${expCount === 1 ? "" : "s"} in ${plan.city}`
          : plan.preferences.experienceInterests?.length
            ? `Matching ${plan.preferences.experienceInterests.join(", ")} experiences`
            : "Tours, tastings and day trips",
      meta: "0.7s",
      wait: 180,
      part: "experience",
      sites: 1,
    },
  ];

  for (const step of steps) {
    emit(ctx, {
      id: `research-${step.label}`,
      label: step.label,
      detail: step.detail,
      status: "active",
      meta: step.meta,
      part: step.part,
      sites: step.sites,
    });
    await sleep(step.wait);
    emit(ctx, {
      id: `research-${step.label}`,
      label: step.label,
      status: "done",
      meta: step.meta,
      part: step.part,
      sites: step.sites,
    });
  }

  for (const pick of selectedOptions(plan)) {
    emit(ctx, {
      id: `pick-${pick.category}`,
      label: `Locked in ${pick.name}`,
      detail: `$${pick.price}`,
      status: "done",
    });
    await sleep(90);
  }

  // Fallback notices are hidden for now during the demo (see option-cards.tsx).
  if (SHOW_LIVE_NOTES) {
    for (const note of plan.live?.notes ?? []) {
      emit(ctx, {
        id: `note-${note.slice(0, 24)}`,
        label: "Heads up",
        detail: note,
        status: "done",
      });
      await sleep(60);
    }
  }

  emit(ctx, {
    id: "research-total",
    label: "Adding it up",
    detail: `Whole trip $${plan.total.toLocaleString("en-US")} · $${Math.max(0, plan.budget - plan.total).toLocaleString("en-US")} left`,
    status: "done",
    meta: "0.2s",
  });
}

/** Streams a short assistant reply in small chunks for a typing feel. */
async function writeReply(
  writer: {
    write: (
      part:
        | { type: "text-start"; id: string }
        | { type: "text-delta"; id: string; delta: string }
        | { type: "text-end"; id: string },
    ) => void;
  },
  text: string,
  id = "reply",
) {
  writer.write({ type: "text-start", id });
  const words = text.split(/(\s+)/);
  let buffer = "";
  for (const word of words) {
    buffer += word;
    if (buffer.length >= 5 || /\s/.test(word)) {
      writer.write({ type: "text-delta", id, delta: buffer });
      buffer = "";
      await sleep(14);
    }
  }
  if (buffer) writer.write({ type: "text-delta", id, delta: buffer });
  writer.write({ type: "text-end", id });
}

function describeChanges(plan: JourneyPlan) {
  const picks = selectedOptions(plan);
  const left = plan.budget - plan.total;
  const pickText = picks
    .map((p) => `${p.category.toLowerCase()}: ${p.name} ($${p.price})`)
    .join(", ");
  return `New total $${plan.total.toLocaleString("en-US")} for ${plan.nights} nights in ${plan.city} from ${plan.origin}, leaving $${left.toLocaleString("en-US")} of your $${plan.budget.toLocaleString("en-US")} budget. Picks — ${pickText}.`;
}

function offlineReply(plan: JourneyPlan, intent: string, text: string) {
  const left = plan.budget - plan.total;
  const leftText = Math.abs(left).toLocaleString("en-US");
  const liveNote = plan.live
    ? [
        plan.live.flights ? "live Duffel flights" : "",
        plan.live.stays ? "live Hotelbeds stays" : "",
        plan.live.transportation || plan.live.carHire ? "live Hotelbeds transportation" : "",
        plan.live.experiences ? "live Hotelbeds experiences" : "",
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  const sourceLine = liveNote ? ` (${liveNote})` : "";
  if (intent === "amend") {
    if (wantsMoreBudget(text)) {
      return `Done — I moved you to cheaper picks so the whole trip fits. New total is $${plan.total.toLocaleString("en-US")} for ${plan.nights} nights in ${plan.city}, leaving ${left >= 0 ? `$${leftText} spare` : `$${leftText} over budget`}.`;
    }
    if (wantsUpgrade(text)) {
      return `Upgraded your stay and flight where the budget allows. New total: $${plan.total.toLocaleString("en-US")}, ${left >= 0 ? `still $${leftText} under your $${plan.budget.toLocaleString("en-US")} budget` : `$${leftText} over your $${plan.budget.toLocaleString("en-US")} budget`}.`;
    }
    return `Updated your ${plan.nights}-night trip to ${plan.city}. ${describeChanges(plan)}`;
  }
  return `Here's a ${plan.nights}-night trip to ${plan.city}, ${plan.country} from ${plan.origin}${sourceLine} that ${left >= 0 ? "fits" : "is slightly over"} your $${plan.budget.toLocaleString("en-US")} budget. Flights, transportation, stay and an experience come to $${plan.total.toLocaleString("en-US")} — ${left >= 0 ? `leaving $${leftText} spare` : `$${leftText} over budget`}. Tell me what you'd like to change and I'll rework it.`;
}

/** Offline / keyless streaming path using the same UI message stream protocol. */
function createOfflineResponse(
  messages: JourneyUIMessage[],
  initialPlan: JourneyPlan | null,
  homeLocation?: HomeLocation,
): AgentResult {
  const userText = lastUserText(messages);
  let planned = offlinePlan(userText, initialPlan);
  let resolveDone!: (value: { messages: JourneyUIMessage[]; plan: JourneyPlan }) => void;
  const done = new Promise<{ messages: JourneyUIMessage[]; plan: JourneyPlan }>(
    (resolve) => {
      resolveDone = resolve;
    },
  );

  const stream = createUIMessageStream<JourneyUIMessage>({
    originalMessages: messages,
    onEnd: ({ messages: allMessages }) => {
      resolveDone({ messages: allMessages, plan: planned.plan });
    },
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      const ctx: ToolContext = {
        plan: planned.plan,
        write: (step) =>
          writer.write({
            type: "data-step",
            id: step.id,
            data: step,
          }),
        writePlan: (next) => {
          planned = { ...planned, plan: next };
          writer.write({
            type: "data-plan",
            data: { plan: next },
          });
        },
        intent: planned.intent,
        homeLocation,
      };

      // Amend with no inventory change: answer instantly from the existing plan.
      if (planned.intent === "amend" && !planned.needsLive) {
        let out = planned.plan;
        if (planned.needsTransfers) {
          out = await withRefreshedTransfers(out, homeLocation);
          planned = { ...planned, plan: out };
        }
        ctx.writePlan(out);
        await writeReply(writer, offlineReply(out, planned.intent, userText));
        writer.write({ type: "finish", finishReason: "stop" });
        return;
      }

      // Live inventory is fetched inside the stream so the user sees progress.
      const progressStep: JourneyStep = {
        id: "live-search",
        label: planned.intent === "new" ? "Checking live flights & Hotelbeds availability" : "Refreshing live flights & Hotelbeds availability",
        detail: `${planned.plan.nights} nights in ${planned.plan.city} · ${formatDateRange(planned.checkIn, planned.checkOut)}`,
        status: "active",
        meta: "live",
      };
      ctx.write(progressStep);

      const live = await loadLiveInventory({
        city: planned.info.city,
        country: planned.info.country,
        checkIn: planned.checkIn,
        checkOut: planned.checkOut,
        nights: planned.plan.nights,
        origin: planned.plan.origin,
        homeLocation: ctx.homeLocation ?? planned.plan.preferences.homeLocation,
        budget: planned.plan.budget,
      });
      ctx.write({ ...progressStep, status: "done" });

      const basePlan = planned.plan;
      let plan = live
        ? applyChanges(basePlan, {
            country: planned.info.country,
            city: planned.info.city,
            nights: basePlan.nights,
            checkIn: planned.checkIn,
            live,
            preferences: homeLocation ? { homeLocation } : undefined,
          })
        : basePlan;
      plan = await reconcileTransfers(plan, homeLocation);
      ctx.plan = plan;
      planned = { ...planned, plan };

      if (planned.intent === "amend") {
        ctx.writePlan(plan);
        await writeReply(writer, offlineReply(plan, planned.intent, userText));
      } else {
        await streamResearch(ctx, plan, planned.intent);
        ctx.writePlan(plan);
        await writeReply(writer, offlineReply(plan, planned.intent, userText));
      }
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });

  return { response: createUIMessageStreamResponse({ stream }), plan: planned.plan, done };
}

/* ---------------------------------- Fireworks tool-calling agent ---------------------------------- */

function planSnapshot(plan: JourneyPlan) {
  return {
    origin: plan.origin,
    city: plan.city,
    country: plan.country,
    nights: plan.nights,
    checkIn: plan.checkIn,
    checkOut: plan.checkOut,
    budget: plan.budget,
    total: plan.total,
    left: plan.budget - plan.total,
    summary: plan.summary,
    live: plan.live,
    preferences: plan.preferences,
    selections: plan.selections,
    options: plan.parts.map((part) => ({
      part: part.key,
      label: part.label,
      options: part.options.map((o) => ({
        id: o.id,
        name: o.name,
        detail: o.detail,
        price: o.price,
        features: o.features,
        source: o.source,
        category: o.category,
        ...(o.rooms?.length
          ? {
              selectedRoomId: o.selectedRoomId,
              rooms: o.rooms.map((r) => ({
                id: r.id,
                name: r.name,
                board: r.board,
                cancellation: r.cancellation,
                price: r.price,
              })),
            }
          : {}),
      })),
    })),
    picks: selectedOptions(plan),
  };
}

function createModelTools(ctx: ToolContext) {
  const commit = (next: JourneyPlan) => {
    ctx.plan = next;
    ctx.writePlan(next);
    return planSnapshot(next);
  };

  return {
    research_journey: tool({
      description:
        "Research a destination for a traveller and return a complete budget-first trip plan with live Duffel flights and live Hotelbeds availability for stays, transportation (airport transfers + car hire) and experiences. Call this for a new journey, or whenever the destination changes. Include origin (where they travel from), check-in date when mentioned, and any preferences they mention (stay features like swimming pool, experience interests like camels, transfer pickup/drop-off, car hire, flight preference).",
      inputSchema: z.object({
        origin: z.string().optional().describe("Where the traveller is leaving from, e.g. London or Oxford Circus"),
        country: z.string().describe("Destination country, e.g. Portugal"),
        city: z.string().describe("Destination city, e.g. Lisbon"),
        nights: z.number().describe("Number of nights (1-30)"),
        checkIn: z.string().optional().describe("Check-in date YYYY-MM-DD if the traveller gave one"),
        budget: z.number().describe("Whole-trip budget in USD"),
        stayFeatures: z.array(z.string()).optional().describe("Requested stay features, e.g. ['swimming pool']"),
        experienceInterests: z.array(z.string()).optional().describe("Requested experience interests, e.g. ['camel']"),
        transportPickup: z.string().optional().describe("Where the transfer should pick the traveller up, e.g. Oxford Circus"),
        transportDropoff: z.string().optional().describe("Where the transfer should drop the traveller off"),
        transportMode: z
          .enum(["taxi", "transit", "transfer", "car-hire"])
          .optional()
          .describe("Preferred transportation mode: transfer/taxi, transit or car-hire"),
        flightPreference: z
          .enum(["cheapest", "direct", "checked-bag", "flexible"])
          .optional()
          .describe("Flight preference if mentioned"),
        summary: z.string().optional().describe("One-sentence plain-English summary of the trip"),
      }),
      execute: async (input) => {
        const info = findCity(input.country, input.city) ?? getCityInfo(input.country, input.city);
        const checkIn = normalizeCheckIn(
          input.checkIn && isValidISODate(input.checkIn) ? input.checkIn : ctx.plan?.checkIn ?? defaultCheckIn(),
        );
        const checkOut = checkOutFor(checkIn, input.nights);
        const prefs: JourneyPreferences = {
          ...(input.stayFeatures?.length ? { stayFeatures: input.stayFeatures } : {}),
          ...(input.experienceInterests?.length ? { experienceInterests: input.experienceInterests } : {}),
          ...(input.transportPickup ? { transportPickup: input.transportPickup } : {}),
          ...(input.transportDropoff ? { transportDropoff: input.transportDropoff } : {}),
          ...(input.transportMode
            ? { transportMode: input.transportMode }
            : input.transportPickup
              ? { transportMode: "taxi" as const }
              : {}),
          ...(input.flightPreference ? { flightPreference: input.flightPreference } : {}),
          checkIn,
        };
        const origin = input.origin?.trim() || ctx.plan?.origin || DEFAULT_ORIGIN;

        const liveStep: JourneyStep = {
          id: "live-search",
          label: "Checking live flights & Hotelbeds availability",
          detail: `${input.nights} nights in ${info.city} · ${formatDateRange(checkIn, checkOut)}`,
          status: "active",
          meta: "live",
        };
        ctx.write(liveStep);
        const live = await loadLiveInventory({
          city: info.city,
          country: info.country,
          checkIn,
          checkOut,
          nights: input.nights,
          origin,
          homeLocation: ctx.homeLocation ?? ctx.plan?.preferences.homeLocation,
          budget: input.budget,
        });
        ctx.write({ ...liveStep, status: "done" });

        const created = createPlan(
          info,
          input.nights,
          input.budget,
          defaultSelections(),
          input.summary,
          {
            origin,
            preferences: {
              ...prefs,
              ...(ctx.homeLocation ? { homeLocation: ctx.homeLocation } : {}),
            },
            live,
          },
        );
        const plan = await reconcileTransfers(created, ctx.homeLocation);
        await streamResearch({ ...ctx, plan }, plan, "new");
        return commit(plan);
      },
    }),

    change_budget: tool({
      description:
        "Change the whole-trip budget for the current journey (e.g. 'change my budget to 600'). Re-prices and re-fits all picks so the total stays within the new budget. Uses the existing live Hotelbeds options (no new API calls).",
      inputSchema: z.object({
        budget: z.number().describe("New whole-trip budget in USD"),
        note: z.string().optional().describe("Short plain-English note about what changed"),
      }),
      execute: async ({ budget, note }) => {
        if (!ctx.plan) {
          return { error: "No journey plan exists yet. Call research_journey first." };
        }
        return commit(applyChanges(ctx.plan, { budget, note }));
      },
    }),

    change_nights: tool({
      description:
        "Change the number of nights (or the check-in date) for the current journey. Refreshes live Hotelbeds availability for the new dates.",
      inputSchema: z.object({
        nights: z.number().describe("New number of nights (1-30)"),
        checkIn: z.string().optional().describe("New check-in date YYYY-MM-DD if the traveller changed the date"),
        note: z.string().optional(),
      }),
      execute: async ({ nights, checkIn, note }) => {
        if (!ctx.plan) {
          return { error: "No journey plan exists yet. Call research_journey first." };
        }
        const nextCheckIn = normalizeCheckIn(
          checkIn && isValidISODate(checkIn) ? checkIn : ctx.plan.checkIn ?? defaultCheckIn(),
        );
        const nextCheckOut = checkOutFor(nextCheckIn, nights);
        const liveStep: JourneyStep = {
          id: "live-search",
          label: "Refreshing live flights & Hotelbeds availability",
          detail: `${nights} nights in ${ctx.plan.city} · ${formatDateRange(nextCheckIn, nextCheckOut)}`,
          status: "active",
          meta: "live",
        };
        ctx.write(liveStep);
        const live = await loadLiveInventory({
          city: ctx.plan.city,
          country: ctx.plan.country,
          checkIn: nextCheckIn,
          checkOut: nextCheckOut,
          nights,
          origin: ctx.plan.origin,
          budget: ctx.plan.budget,
        });
        ctx.write({ ...liveStep, status: "done" });
        return commit(applyChanges(ctx.plan, { nights, checkIn: nextCheckIn, live, note }));
      },
    }),

    change_origin: tool({
      description:
        "Change where the traveller departs from (e.g. 'I'm flying from Manchester' or 'leaving from Oxford Circus'). Updates flight origins and any transfer pickup. Uses the existing live Duffel/Hotelbeds options (no new API calls).",
      inputSchema: z.object({
        origin: z.string().describe("New origin place name, e.g. Manchester"),
        note: z.string().optional(),
      }),
      execute: async ({ origin, note }) => {
        if (!ctx.plan) {
          return { error: "No journey plan exists yet. Call research_journey first." };
        }
        return commit(applyChanges(ctx.plan, { origin, note }));
      },
    }),

    change_part: tool({
      description:
        "Change one category of the current journey — flight, stay, transport (airport transfers: home ↔ departure airport + destination airport ↔ hotel, or car hire) or experience. Use for requests like 'find other stays with a swimming pool', 'I want a different hotel', 'make sure the transfer picks me up from Oxford Circus', 'I want car hire', 'I want a more interesting experience with camels', 'I want a direct flight', 'pick the double standard room', 'switch to the breakfast-included room'. You can pick a specific optionId (and for stays a roomId within that hotel) and/or add feature/interest/pickup preferences; the planner re-fits picks to stay within budget. Selecting a different stay or flight automatically re-routes the airport transfers to the new hotel or flight times. For experiences, travellers can select several at once: pass experienceIds to replace the whole set, or experienceAction ('add' | 'remove') with optionId to add/remove a single experience while keeping the others.",
      inputSchema: z.object({
        part: z
          .enum(["flight", "transport", "stay", "experience"])
          .describe("Which category to change"),
        optionId: z
          .string()
          .optional()
          .describe("Specific option id to select (see the current plan's options)"),
        roomId: z
          .string()
          .optional()
          .describe("For part 'stay': specific room-rate id within the chosen hotel option (see the option's rooms in the plan snapshot)"),
        experienceAction: z
          .enum(["add", "remove", "replace"])
          .optional()
          .describe("For part 'experience': add/remove optionId from the selected set, or replace the whole set"),
        experienceIds: z
          .array(z.string())
          .optional()
          .describe("For part 'experience': full list of experience option ids to select (multiple allowed)"),
        stayFeatures: z
          .array(z.string())
          .optional()
          .describe("Stay features to require, e.g. ['swimming pool']"),
        experienceInterests: z
          .array(z.string())
          .optional()
          .describe("Experience interests to match, e.g. ['camel']"),
        transportPickup: z
          .string()
          .optional()
          .describe("Transfer pickup location, e.g. Oxford Circus"),
        transportDropoff: z.string().optional().describe("Transfer drop-off location"),
        transportMode: z
          .enum(["taxi", "transit", "transfer", "car-hire"])
          .optional()
          .describe("Preferred transportation mode: transfer/taxi, transit or car-hire"),
        flightPreference: z
          .enum(["cheapest", "direct", "checked-bag", "flexible"])
          .optional()
          .describe("Flight preference"),
        note: z.string().optional().describe("Short plain-English note about what changed"),
      }),
      execute: async (input) => {
        if (!ctx.plan) {
          return { error: "No journey plan exists yet. Call research_journey first." };
        }
        const prefs: Partial<JourneyPreferences> = {
          ...(input.stayFeatures?.length ? { stayFeatures: input.stayFeatures } : {}),
          ...(input.experienceInterests?.length
            ? { experienceInterests: input.experienceInterests }
            : {}),
          ...(input.transportPickup ? { transportPickup: input.transportPickup } : {}),
          ...(input.transportDropoff ? { transportDropoff: input.transportDropoff } : {}),
          ...(input.transportMode ? { transportMode: input.transportMode } : {}),
          ...(input.transportPickup ? { transportMode: "taxi" as const } : {}),
          ...(input.flightPreference ? { flightPreference: input.flightPreference } : {}),
        };
        const selections: Partial<JourneySelections> = {};
        if (input.part === "experience") {
          const current = experienceIdsOf(ctx.plan.selections);
          let next: string[];
          if (input.experienceIds?.length) {
            next = [...input.experienceIds];
          } else if (input.optionId && input.experienceAction === "add") {
            next = current.includes(input.optionId)
              ? current
              : [...current, input.optionId];
          } else if (input.optionId && input.experienceAction === "remove") {
            next = current.filter((id) => id !== input.optionId);
            if (!next.length) next = current;
          } else if (input.optionId) {
            // Picking a specific experience from the cards replaces the selection.
            next = [input.optionId];
          } else {
            next = current;
          }
          selections.experience = next[0];
          selections.experiences = next;
        } else if (input.optionId) {
          selections[input.part] = input.optionId;
        }
        if (input.part === "stay" && input.roomId) {
          selections.stayRoom = input.roomId;
        }
        if (input.part === "transport" && input.transportMode) {
          const transportPart = ctx.plan.parts.find((p) => p.key === "transport");
          const options = transportPart?.options ?? [];
          const has = (id: string) => options.some((o) => o.id === id);
          const pickBy = (filter: (o: (typeof options)[number]) => boolean) =>
            [...options.filter(filter)].sort((a, b) => a.price - b.price)[0]?.id;
          if (input.transportMode === "car-hire") {
            selections.transport = pickBy((o) => o.category === "car-hire") ?? options[0]?.id;
          } else if (input.transportMode === "taxi" && has("private")) {
            selections.transport = "private";
          } else {
            // Airport transfers: cheapest live Hotelbeds transfer, else first.
            selections.transport =
              pickBy((o) => o.category === "transfer") ?? options[0]?.id;
          }
        }
        if (input.part === "flight" && input.flightPreference) {
          selections.flight =
            input.flightPreference === "direct"
              ? "direct"
              : input.flightPreference === "checked-bag"
                ? "comfort"
                : "flex";
        }
        // Selecting a different stay or flight re-routes airport transfers
        // (home ↔ airport + airport ↔ new hotel, or new flight times).
        const needsTransferRefresh =
          input.part === "stay" ||
          input.part === "flight" ||
          Boolean(input.transportPickup);
        let transports: JourneyOption[] | null | undefined;
        if (needsTransferRefresh) {
          const step: JourneyStep = {
            id: "transfer-refresh",
            label: "Updating airport transfers for your pick",
            detail: "Home ↔ airport + airport ↔ hotel · Hotelbeds",
            status: "active",
            meta: "live",
          };
          ctx.write(step);
          const merged = applyChanges(ctx.plan, {
            preferences: prefs,
            selections,
            note: input.note,
          });
          const refreshed = await refreshPlanTransfers({
            ...merged,
            preferences: { ...merged.preferences, homeLocation: ctx.homeLocation ?? merged.preferences.homeLocation },
          }).catch(() => null);
          if (refreshed?.options?.length) {
            transports = refreshed.options;
          }
          ctx.write({ ...step, status: "done" });
        }
        return commit(
          applyChanges(ctx.plan, {
            preferences: prefs,
            selections,
            transports,
            note: input.note,
          }),
        );
      },
    }),
  };
}

/** Runs the Fireworks-backed agent with streaming UI data parts and tool calls. */
export async function runJourneyAgent(
  messages: JourneyUIMessage[],
  initialPlan: JourneyPlan | null,
  homeLocation?: HomeLocation,
): Promise<AgentResult> {
  const model = getModel();
  if (!model) return createOfflineResponse(messages, initialPlan, homeLocation);

  const userText = lastUserText(messages);
  const destination = parseDestination(userText);
  const destinationChanged =
    Boolean(destination) &&
    (!initialPlan ||
      destination!.city.toLowerCase() !== initialPlan.city.toLowerCase());
  const intent: "new" | "amend" = initialPlan && !destinationChanged ? "amend" : "new";

  let latestPlan: JourneyPlan | null = initialPlan;
  let resolveDone!: (value: { messages: JourneyUIMessage[]; plan: JourneyPlan }) => void;
  const done = new Promise<{ messages: JourneyUIMessage[]; plan: JourneyPlan }>(
    (resolve) => {
      resolveDone = resolve;
    },
  );
  const fallbackPlan = () =>
    latestPlan ??
    initialPlan ??
    createPlan(getCityInfo("Portugal", "Lisbon"), DEFAULT_NIGHTS, DEFAULT_BUDGET, undefined, undefined, {
      origin: DEFAULT_ORIGIN,
      preferences: { checkIn: normalizeCheckIn(parseCheckIn(userText) ?? defaultCheckIn()) },
    });

  /** Deterministic fallback that still uses live Hotelbeds inventory. */
  const runOfflineFallback = async (
    write: (step: JourneyStep) => void,
    writePlan: (plan: JourneyPlan) => void,
    reply: (text: string) => Promise<void>,
  ) => {
    const planned = offlinePlan(userText, initialPlan);
    let plan = planned.plan;
    if (planned.needsLive) {
      const progress: JourneyStep = {
        id: "live-search",
        label: planned.intent === "new" ? "Checking live flights & Hotelbeds availability" : "Refreshing live flights & Hotelbeds availability",
        detail: `${plan.nights} nights in ${plan.city} · ${formatDateRange(planned.checkIn, planned.checkOut)}`,
        status: "active",
        meta: "live",
      };
      write(progress);
      const live = await loadLiveInventory({
        city: planned.info.city,
        country: planned.info.country,
        checkIn: planned.checkIn,
        checkOut: planned.checkOut,
        nights: plan.nights,
        origin: plan.origin,
        homeLocation: homeLocation ?? initialPlan?.preferences.homeLocation,
        budget: plan.budget,
      });
      write({ ...progress, status: "done" });
      if (live) {
        plan = applyChanges(plan, {
          country: planned.info.country,
          city: planned.info.city,
          nights: plan.nights,
          checkIn: planned.checkIn,
          live,
          preferences: homeLocation ? { homeLocation } : undefined,
        });
        plan = await reconcileTransfers(plan, homeLocation);
      }
    }
    if (planned.needsTransfers && !planned.needsLive) {
      const step: JourneyStep = {
        id: "transfer-refresh",
        label: "Updating airport transfers for your pick",
        detail: "Home ↔ airport + airport ↔ hotel · Hotelbeds",
        status: "active",
        meta: "live",
      };
      write(step);
      plan = await withRefreshedTransfers(plan, homeLocation);
      write({ ...step, status: "done" });
    }
    latestPlan = plan;
    const fallbackCtx: ToolContext = {
      plan,
      intent: planned.intent,
      write,
      writePlan,
      homeLocation,
    };
    if (planned.intent === "amend" && !planned.needsLive) {
      writePlan(plan);
    } else {
      await streamResearch(fallbackCtx, plan, planned.intent);
      writePlan(plan);
    }
    await reply(offlineReply(plan, planned.intent, userText));
  };

  const stream = createUIMessageStream<JourneyUIMessage>({
    originalMessages: messages,
    onEnd: ({ messages: allMessages }) => {
      resolveDone({ messages: allMessages, plan: fallbackPlan() });
    },
    execute: async ({ writer }) => {
      writer.write({ type: "start" });

      const ctx: ToolContext = {
        plan: initialPlan,
        intent,
        homeLocation,
        write: (step) =>
          writer.write({ type: "data-step", id: step.id, data: step }),
        writePlan: (plan) => {
          latestPlan = plan;
          writer.write({ type: "data-plan", data: { plan } });
        },
      };

      const thinkingStep: JourneyStep = {
        id: "thinking",
        label: intent === "amend" ? "Reworking your plan" : "Understanding your trip",
        status: "active",
        meta: "0.1s",
      };
      ctx.write(thinkingStep);

      try {
        const modelMessages = await convertToModelMessages(
          messages.map((message) => ({
            ...message,
            // The client only needs data parts (steps/plan) — they are not model input.
            parts: message.parts.filter((part) => !part.type.startsWith("data-")),
          })),
        );
        const result = streamText({
          model,
          instructions: [
            "You are Doable's budget-first travel planner.",
            "You help a traveller plan an entire trip within a single total budget covering flights, stay, transportation (home ↔ departure airport + destination airport ↔ hotel transfers, and car hire) and experiences, in that order: Flight, Stay, Transportation, Experience.",
            "Transportation covers only the airport transfers (home ↔ departure airport and destination airport ↔ selected hotel, round trip); experiences never need transport. When the stay or flight changes, the planner re-routes the airport transfers to the new hotel or flight times.",
            "Flights come from live Duffel availability (test mode) and stays, transportation and experiences come from live Hotelbeds availability (test environment) when available; anything else is illustrative. Never claim a live option is bookable from here — booking confirmation is not enabled yet.",
            "You have tools: research_journey (new journey or destination change), change_budget, change_nights (also check-in date changes), change_origin, and change_part (flight, transport, stay, experience).",
            "Always call a tool for any request to plan or change a journey — including budget changes ('change my budget to 600'), nights or dates, origin, transfer pickup locations (e.g. 'taxi from Oxford Circus' or 'transfer from the airport'), car hire ('I want a car hire'), stay features (e.g. 'other stays with a swimming pool'), experience interests (e.g. 'an experience with camels'), or flight preferences (direct, checked bag, cheapest).",
            "If the traveller asks for 'other stays' or 'something more interesting' without specifics, call change_part with the part and pick a different optionId than the currently selected one from the plan snapshot.",
            "When the traveller picks a specific option from the option cards (messages like 'Change the stay to Chiado boutique'), call change_part with that part and that exact optionId from the plan snapshot — do not change other parts.",
            "Travellers can add several experiences at once if the budget allows. Messages like 'Add the Sunset sail experience' or 'Remove the Sintra day trip' mean add/remove that experience to/from selections.experiences while keeping the others — use change_part with part 'experience' and experienceIds (full list) or experienceAction/optionId.",
            "When the traveller adds an experience and the budget cannot fit everything, the planner drops the most expensive extra experience automatically; tell them what was dropped or which pick was downgraded.",
            "After the tool runs, reply in 1-3 short, friendly sentences with the new total and remaining budget. Do not use markdown tables or lists.",
            "Never invent prices — use only what the tools return.",
            latestPlan
              ? `Current plan snapshot: ${JSON.stringify(planSnapshot(latestPlan))}.`
              : "No journey plan exists yet. Use research_journey first.",
          ].join(" "),
          messages: modelMessages,
          tools: createModelTools(ctx),
          stopWhen: isStepCount(6),
          maxOutputTokens: 700,
          temperature: 0.2,
          onStepEnd: () => {
            ctx.write({
              id: "thinking",
              label: thinkingStep.label,
              status: "done",
              meta: "0.1s",
            });
          },
        });

        writer.merge(
          toUIMessageStream({
            stream: result.stream,
            sendStart: false,
          }),
        );
      } catch {
        // Model call failed — fall back to the deterministic planner (with live inventory).
        ctx.write({ id: "thinking", label: thinkingStep.label, status: "done", meta: "0.1s" });
        await runOfflineFallback(
          (step) => writer.write({ type: "data-step", id: step.id, data: step }),
          (plan) => {
            latestPlan = plan;
            writer.write({ type: "data-plan", data: { plan } });
          },
          (text) => writeReply(writer, text),
        );
        writer.write({ type: "finish", finishReason: "stop" });
      }
    },
  });

  return {
    response: createUIMessageStreamResponse({ stream }),
    plan: fallbackPlan(),
    done,
  };
}

export type { JourneyUIMessage };
