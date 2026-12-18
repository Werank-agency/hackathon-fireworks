import { NextRequest, NextResponse } from "next/server";
import { runJourneyAgent } from "@/lib/ai-agent";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { updateJourney } from "@/lib/journey-store";
import type { HomeLocation, JourneyPlan, JourneyUIMessage } from "@/lib/journey-types";

export const maxDuration = 60;

function lastUserText(messages: JourneyUIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "user") continue;
    const text = message.parts
      .filter((part): part is { type: "text"; text: string } => part.type === "text")
      .map((part) => part.text)
      .join(" ")
      .trim();
    if (text) return text;
  }
  return "";
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    messages?: JourneyUIMessage[];
    journeyId?: string;
    plan?: JourneyPlan | null;
    homeLocation?: HomeLocation;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  const initialPlan = body.plan ?? null;
  const journeyId = body.journeyId ?? null;
  const userId = user.id;

  // Mark the journey as planning before we start streaming.
  if (journeyId) {
    await updateJourney(token, userId, journeyId, {
      status: "planning",
      lastMessage: lastUserText(messages).slice(0, 120),
    }).catch(() => {});
  }

  const homeLocation: HomeLocation | undefined =
    body.homeLocation && typeof body.homeLocation.label === "string"
      ? {
          label: body.homeLocation.label.slice(0, 120),
          address:
            typeof body.homeLocation.address === "string"
              ? body.homeLocation.address.slice(0, 200)
              : undefined,
          lat: typeof body.homeLocation.lat === "number" ? body.homeLocation.lat : undefined,
          lng: typeof body.homeLocation.lng === "number" ? body.homeLocation.lng : undefined,
        }
      : undefined;

  const { response, done } = await runJourneyAgent(messages, initialPlan, homeLocation);

  // Persist the finished conversation + plan once the agent stream ends.
  // This is driven by the stream's own completion promise, so it does not
  // depend on the browser staying connected or on a client PATCH arriving.
  if (journeyId) {
    void done
      .then(async ({ messages: allMessages, plan: finalPlan }) => {
        const saved = await updateJourney(token, userId, journeyId, {
          origin: finalPlan.origin,
          country: finalPlan.country,
          city: finalPlan.city,
          nights: finalPlan.nights,
          budget: finalPlan.budget,
          status: "planned",
          plan: finalPlan,
          messages: allMessages,
          lastMessage: lastUserText(messages).slice(0, 120),
        });
        if (!saved) {
          console.error("[chat] failed to persist journey", journeyId);
        }
      })
      .catch((error) => {
        console.error("[chat] persistence error", error);
      });
  }

  return response;
}
