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
import type {
  JourneyPartKey,
  JourneyPlan,
  JourneyPreferences,
  JourneySelections,
  JourneyStep,
  JourneyUIMessage,
} from "@/lib/journey-types";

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
  if (/\b(metro|tram|subway|public transport|transit|bus pass)\b/.test(lower)) return "transit";
  if (/\bairport transfer\b/.test(lower)) return "transfer";
  if (/\b(taxi|cab)\b/.test(lower)) return "taxi";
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
  }
  return null;
}

/** Matches a direct pick made from the option cards, e.g. "Change the stay to Chiado boutique". */
function parseDirectSelection(
  text: string,
  previous: JourneyPlan | null,
): Partial<JourneySelections> | null {
  if (!previous) return null;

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
    /\bchange\s+(?:the\s+)?(flight|taxi|transport|transfer|stay|hotel|experience)\s+to\s+(.+?)\.?$/i,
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

/** Builds a plan from the request when the model is unavailable (offline fallback). */
function offlinePlan(
  userText: string,
  previous: JourneyPlan | null,
): { plan: JourneyPlan; intent: "new" | "amend" } {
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
    const safeNights = nights ?? previous?.nights ?? DEFAULT_NIGHTS;
    const effectiveBudget = cheaper && !budgetNumber
      ? Math.max(150, Math.round(safeBudget * 0.85))
      : safeBudget;
    const base = previous && !destinationChanged ? previous : null;
    const changes: PlanChanges = {
      country: info.country,
      city: info.city,
      nights: safeNights,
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
      return { plan: applyChanges(base, changes), intent: "new" };
    }
    const created = createPlan(info, safeNights, effectiveBudget, changes.selections, undefined, {
      origin: changes.origin,
      preferences: changes.preferences,
    });
    // Re-apply via applyChanges so feature/interests preferences get selected.
    return {
      plan: applyChanges(
        { ...created, preferences: {}, selections: created.selections },
        changes,
      ),
      intent: "new",
    };
  }

  // Amendment to the existing plan.
  const changes: PlanChanges = {
    nights: nights ?? undefined,
    budget:
      budgetNumber ??
      (cheaper ? Math.max(150, Math.round(previous.budget * 0.85)) : undefined),
    origin: origin ?? undefined,
    preferences: {},
    ...(directSelection ? { selections: directSelection } : {}),
  };

  if (cheaper) {
    changes.selections = { ...changes.selections, stay: "value", experience: "food" };
  }
  if (upgrade) {
    changes.selections = { ...changes.selections, stay: "premium", flight: "comfort" };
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

  return { plan: applyChanges(previous, changes), intent: "amend" };
}

/* ---------------------------------- shared streaming helpers ---------------------------------- */

/** Streams the research steps with small pauses so the UI feels alive. */
async function streamResearch(ctx: ToolContext, plan: JourneyPlan, intent: string) {
  const origin = plan.origin || DEFAULT_ORIGIN;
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
      detail: `${plan.nights} nights in ${plan.city}, ${plan.country} from ${origin} · $${plan.budget.toLocaleString("en-US")}`,
      meta: "0.2s",
      wait: 240,
    },
    {
      label: "Searching flights",
      detail: `${origin} → ${plan.city} · fares compared · 3 shortlisted`,
      meta: "0.8s",
      wait: 380,
      part: "flight",
      sites: 3,
    },
    {
      label: "Checking airport transfers",
      detail: plan.preferences.transportPickup
        ? `Taxi from ${plan.preferences.transportPickup} · 3 options`
        : "Taxi vs metro vs transfer · 3 options",
      meta: "0.5s",
      wait: 280,
      part: "transport",
      sites: 3,
    },
    {
      label: "Scanning stays",
      detail: plan.preferences.stayFeatures?.length
        ? `Filtering for ${plan.preferences.stayFeatures.join(", ")} in ${plan.city}`
        : `Places in ${plan.city} that fit your number`,
      meta: "1.1s",
      wait: 420,
      part: "stay",
      sites: 4,
    },
    {
      label: "Finding experiences",
      detail: plan.preferences.experienceInterests?.length
        ? `Matching ${plan.preferences.experienceInterests.join(", ")} experiences`
        : "Tours, tastings and day trips",
      meta: "0.7s",
      wait: 340,
      part: "experience",
      sites: 3,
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
    await sleep(130);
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
  const left = Math.max(0, plan.budget - plan.total);
  if (intent === "amend") {
    if (wantsMoreBudget(text)) {
      return `Done — I moved you to cheaper picks so the whole trip fits. New total is $${plan.total.toLocaleString("en-US")} for ${plan.nights} nights in ${plan.city}, leaving $${left.toLocaleString("en-US")} spare.`;
    }
    if (wantsUpgrade(text)) {
      return `Upgraded your stay and flight where the budget allows. New total: $${plan.total.toLocaleString("en-US")}, still $${left.toLocaleString("en-US")} under your $${plan.budget.toLocaleString("en-US")} budget.`;
    }
    return `Updated your ${plan.nights}-night trip to ${plan.city}. ${describeChanges(plan)}`;
  }
  return `Here's a ${plan.nights}-night trip to ${plan.city}, ${plan.country} from ${plan.origin} that fits your $${plan.budget.toLocaleString("en-US")} budget. Flights, local transport, stay and an experience come to $${plan.total.toLocaleString("en-US")} — leaving $${left.toLocaleString("en-US")} spare. Tell me what you'd like to change and I'll rework it.`;
}

/** Offline / keyless streaming path using the same UI message stream protocol. */
function createOfflineResponse(
  messages: JourneyUIMessage[],
  initialPlan: JourneyPlan | null,
): AgentResult {
  const userText = lastUserText(messages);
  const { plan, intent } = offlinePlan(userText, initialPlan);
  const ctx: ToolContext = {
    plan,
    write: () => {},
    writePlan: () => {},
    intent,
  };

  let resolveDone!: (value: { messages: JourneyUIMessage[]; plan: JourneyPlan }) => void;
  const done = new Promise<{ messages: JourneyUIMessage[]; plan: JourneyPlan }>(
    (resolve) => {
      resolveDone = resolve;
    },
  );

  const stream = createUIMessageStream<JourneyUIMessage>({
    originalMessages: messages,
    onEnd: ({ messages: allMessages }) => {
      resolveDone({ messages: allMessages, plan });
    },
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      ctx.write = (step) =>
        writer.write({
          type: "data-step",
          id: step.id,
          data: step,
        });
      ctx.writePlan = (next) =>
        writer.write({
          type: "data-plan",
          data: { plan: next },
        });

      if (intent === "amend") {
        ctx.writePlan(plan);
        await writeReply(writer, offlineReply(plan, intent, userText));
      } else {
        await streamResearch(ctx, plan, intent);
        ctx.writePlan(plan);
        await writeReply(writer, offlineReply(plan, intent, userText));
      }
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });

  return { response: createUIMessageStreamResponse({ stream }), plan, done };
}

/* ---------------------------------- Fireworks tool-calling agent ---------------------------------- */

function planSnapshot(plan: JourneyPlan) {
  return {
    origin: plan.origin,
    city: plan.city,
    country: plan.country,
    nights: plan.nights,
    budget: plan.budget,
    total: plan.total,
    left: plan.budget - plan.total,
    summary: plan.summary,
    preferences: plan.preferences,
    selections: plan.selections,
    options: plan.parts.map((part) => ({
      part: part.key,
      options: part.options.map((o) => ({
        id: o.id,
        name: o.name,
        detail: o.detail,
        price: o.price,
        features: o.features,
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
        "Research a destination for a traveller and return a complete budget-first trip plan. Call this for a new journey, or whenever the destination changes. Include origin (where they travel from) and any preferences they mention (stay features like swimming pool, experience interests like camels, taxi pickup/drop-off, flight preference).",
      inputSchema: z.object({
        origin: z.string().optional().describe("Where the traveller is leaving from, e.g. London or Oxford Circus"),
        country: z.string().describe("Destination country, e.g. Portugal"),
        city: z.string().describe("Destination city, e.g. Lisbon"),
        nights: z.number().describe("Number of nights (1-30)"),
        budget: z.number().describe("Whole-trip budget in USD"),
        stayFeatures: z.array(z.string()).optional().describe("Requested stay features, e.g. ['swimming pool']"),
        experienceInterests: z.array(z.string()).optional().describe("Requested experience interests, e.g. ['camel']"),
        transportPickup: z.string().optional().describe("Where the taxi should pick the traveller up, e.g. Oxford Circus"),
        transportDropoff: z.string().optional().describe("Where the taxi should drop the traveller off"),
        flightPreference: z
          .enum(["cheapest", "direct", "checked-bag", "flexible"])
          .optional()
          .describe("Flight preference if mentioned"),
        summary: z.string().optional().describe("One-sentence plain-English summary of the trip"),
      }),
      execute: async (input) => {
        const info = findCity(input.country, input.city) ?? getCityInfo(input.country, input.city);
        const prefs: JourneyPreferences = {
          ...(input.stayFeatures?.length ? { stayFeatures: input.stayFeatures } : {}),
          ...(input.experienceInterests?.length ? { experienceInterests: input.experienceInterests } : {}),
          ...(input.transportPickup ? { transportPickup: input.transportPickup } : {}),
          ...(input.transportDropoff ? { transportDropoff: input.transportDropoff } : {}),
          ...(input.transportPickup ? { transportMode: "taxi" as const } : {}),
          ...(input.flightPreference ? { flightPreference: input.flightPreference } : {}),
        };
        const origin = input.origin?.trim() || ctx.plan?.origin || DEFAULT_ORIGIN;
        const plan = createPlan(
          info,
          input.nights,
          input.budget,
          defaultSelections(),
          input.summary,
          { origin, preferences: prefs },
        );
        await streamResearch({ ...ctx, plan }, plan, "new");
        return commit(plan);
      },
    }),

    change_budget: tool({
      description:
        "Change the whole-trip budget for the current journey (e.g. 'change my budget to 600'). Re-prices and re-fits all picks so the total stays within the new budget.",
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
      description: "Change the number of nights for the current journey.",
      inputSchema: z.object({
        nights: z.number().describe("New number of nights (1-30)"),
        note: z.string().optional(),
      }),
      execute: async ({ nights, note }) => {
        if (!ctx.plan) {
          return { error: "No journey plan exists yet. Call research_journey first." };
        }
        return commit(applyChanges(ctx.plan, { nights, note }));
      },
    }),

    change_origin: tool({
      description:
        "Change where the traveller departs from (e.g. 'I'm flying from Manchester' or 'leaving from Oxford Circus'). Updates flight origins and any taxi pickup.",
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
        "Change one category of the current journey — flight, transport (taxi), stay or experience. Use for requests like 'find other stays with a swimming pool', 'make sure the taxi picks me up from Oxford Circus', 'I want a more interesting experience with camels', 'I want a direct flight'. You can pick a specific optionId and/or add feature/interest/pickup preferences; the planner re-fits picks to stay within budget. For experiences, travellers can select several at once: pass experienceIds to replace the whole set, or experienceAction ('add' | 'remove') with optionId to add/remove a single experience while keeping the others.",
      inputSchema: z.object({
        part: z
          .enum(["flight", "transport", "stay", "experience"])
          .describe("Which category to change"),
        optionId: z
          .string()
          .optional()
          .describe("Specific option id to select (see the current plan's options)"),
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
          .describe("Taxi pickup location, e.g. Oxford Circus"),
        transportDropoff: z.string().optional().describe("Taxi drop-off location"),
        transportMode: z
          .enum(["taxi", "transit", "transfer"])
          .optional()
          .describe("Preferred local transport mode"),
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
        if (input.part === "transport" && input.transportMode) {
          selections.transport =
            input.transportMode === "taxi"
              ? "taxis"
              : input.transportMode === "transit"
                ? "transit"
                : "transfer";
        }
        if (input.part === "flight" && input.flightPreference) {
          selections.flight =
            input.flightPreference === "direct"
              ? "direct"
              : input.flightPreference === "checked-bag"
                ? "comfort"
                : "flex";
        }
        return commit(
          applyChanges(ctx.plan, {
            preferences: prefs,
            selections,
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
): Promise<AgentResult> {
  const model = getModel();
  if (!model) return createOfflineResponse(messages, initialPlan);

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
    });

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
            "You help a traveller plan an entire trip within a single total budget covering flights, local transport, stay and experiences.",
            "You have tools: research_journey (new journey or destination change), change_budget, change_nights, change_origin, and change_part (flight, transport, stay, experience).",
            "Always call a tool for any request to plan or change a journey — including budget changes ('change my budget to 600'), nights, origin, taxi pickup locations (e.g. 'taxi from Oxford Circus'), stay features (e.g. 'other stays with a swimming pool'), experience interests (e.g. 'an experience with camels'), or flight preferences (direct, checked bag, cheapest).",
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
        // Model call failed — fall back to the deterministic planner.
        ctx.write({ id: "thinking", label: thinkingStep.label, status: "done", meta: "0.1s" });
        const fallback = offlinePlan(userText, initialPlan);
        latestPlan = fallback.plan;
        if (fallback.intent === "new") {
          await streamResearch(ctx, fallback.plan, fallback.intent);
        }
        ctx.writePlan(fallback.plan);
        await writeReply(writer, offlineReply(fallback.plan, fallback.intent, userText));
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
