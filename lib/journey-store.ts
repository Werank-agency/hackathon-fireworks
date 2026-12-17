import "server-only";

import PocketBase from "pocketbase";
import { getPocketBaseUrl } from "@/lib/auth";
import {
  journeyRecordToSummary,
  sortJourneys,
  type JourneyRecordLike,
} from "@/lib/journey-record";
import type {
  DashboardUser,
  JourneyPlan,
  JourneySummary,
  JourneyUIMessage,
} from "@/lib/journey-types";

export type { DashboardUser, JourneySummary };

function clientWithToken(token: string) {
  const pb = new PocketBase(getPocketBaseUrl());
  pb.authStore.save(token, null);
  return pb;
}

export async function loadJourneys(
  token: string,
  userId: string,
): Promise<JourneySummary[]> {
  const pb = clientWithToken(token);
  try {
    const records = await pb.collection("journeys").getFullList<JourneyRecordLike>({
      filter: pb.filter("user = {:user}", { user: userId }),
      // Sort in memory so a missing `updated` field can never empty the list.
      requestKey: null,
    });
    return sortJourneys(records.map(journeyRecordToSummary));
  } catch (error) {
    console.error("[journeys] loadJourneys failed", error);
    return [];
  }
}

export const toSummary = journeyRecordToSummary;

export async function createJourney(
  token: string,
  userId: string,
  data: { title: string; origin?: string; country?: string; city?: string; nights?: number; budget?: number },
): Promise<JourneySummary | null> {
  const pb = clientWithToken(token);
  try {
    const record = await pb.collection("journeys").create<JourneyRecordLike>({
      user: userId,
      title: data.title,
      origin: data.origin,
      country: data.country,
      city: data.city,
      nights: data.nights,
      budget: data.budget,
      status: "planning",
      messages: [],
      lastMessage: "",
    });
    return journeyRecordToSummary(record);
  } catch (error) {
    console.error("[journeys] createJourney failed", error);
    return null;
  }
}

export async function updateJourney(
  token: string,
  userId: string,
  journeyId: string,
  patch: Partial<{
    title: string;
    origin: string;
    country: string;
    city: string;
    nights: number;
    budget: number;
    status: string;
    plan: JourneyPlan | null;
    messages: JourneyUIMessage[];
    lastMessage: string;
  }>,
): Promise<JourneySummary | null> {
  const pb = clientWithToken(token);
  try {
    const existing = await pb
      .collection("journeys")
      .getOne<JourneyRecordLike>(journeyId);
    if (existing.user !== userId) return null;
    const clean = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    const record = await pb
      .collection("journeys")
      .update<JourneyRecordLike>(journeyId, clean);
    return journeyRecordToSummary(record);
  } catch (error) {
    console.error("[journeys] updateJourney failed", error);
    return null;
  }
}

export async function deleteJourney(
  token: string,
  userId: string,
  journeyId: string,
): Promise<boolean> {
  const pb = clientWithToken(token);
  try {
    const existing = await pb
      .collection("journeys")
      .getOne<JourneyRecordLike>(journeyId);
    if (existing.user !== userId) return false;
    await pb.collection("journeys").delete(journeyId);
    return true;
  } catch (error) {
    console.error("[journeys] deleteJourney failed", error);
    return false;
  }
}
