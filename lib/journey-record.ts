import type {
  JourneyPlan,
  JourneySummary,
  JourneyUIMessage,
} from "@/lib/journey-types";

/** Shape of a `journeys` record as returned by PocketBase (REST or realtime). */
export type JourneyRecordLike = {
  id: string;
  user?: string;
  title?: string;
  origin?: string;
  country?: string;
  city?: string;
  nights?: number;
  budget?: number;
  status?: string;
  plan?: JourneyPlan | null;
  messages?: JourneyUIMessage[];
  lastMessage?: string;
  created?: string;
  updated?: string;
};

export function journeyRecordToSummary(record: JourneyRecordLike): JourneySummary {
  return {
    id: record.id,
    title: record.title?.trim() || "Untitled journey",
    origin: record.origin ?? "",
    country: record.country ?? "",
    city: record.city ?? "",
    nights: record.nights ?? 0,
    budget: record.budget ?? 0,
    status: record.status ?? "planning",
    plan: record.plan ?? null,
    messages: Array.isArray(record.messages) ? record.messages : [],
    lastMessage: record.lastMessage ?? "",
    updated: record.updated ?? record.created ?? new Date().toISOString(),
  };
}

export function sortJourneys(journeys: JourneySummary[]): JourneySummary[] {
  return [...journeys].sort((a, b) => {
    // In-progress plans stay pinned so leaving mid-generation never hides them.
    const aWorking = a.status === "planning" ? 1 : 0;
    const bWorking = b.status === "planning" ? 1 : 0;
    if (aWorking !== bWorking) return bWorking - aWorking;
    return (b.updated ?? "").localeCompare(a.updated ?? "");
  });
}
