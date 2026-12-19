import { after, NextRequest, NextResponse } from "next/server";
import { completeJourneyTurn, runJourneyAgent } from "@/lib/ai-agent";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { updateJourney } from "@/lib/journey-store";
import type { HomeLocation, JourneyPlan, JourneyUIMessage } from "@/lib/journey-types";

export const maxDuration = 120;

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

  // Persist the prompt immediately so leaving the page mid-stream still leaves
  // the journey (and at least the latest user message) in the sidebar.
  if (journeyId) {
    await updateJourney(token, userId, journeyId, {
      status: "planning",
      lastMessage: lastUserText(messages).slice(0, 120),
      messages,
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

  // Persist after the stream closes. If the browser aborted mid-research
  // (switch journey / refresh), finish the turn server-side so the journey
  // still completes and stays in the sidebar.
  if (journeyId) {
    after(async () => {
      try {
        const streamed = await Promise.race([
          done,
          new Promise<null>((resolve) => {
            setTimeout(() => resolve(null), 2500);
          }),
        ]);
        const result =
          streamed ??
          (await completeJourneyTurn(messages, initialPlan, homeLocation));

        const saved = await updateJourney(token, userId, journeyId, {
          title: `${result.plan.origin} → ${result.plan.city}`.slice(0, 80),
          origin: result.plan.origin,
          country: result.plan.country,
          city: result.plan.city,
          nights: result.plan.nights,
          budget: result.plan.budget,
          status: "planned",
          plan: result.plan,
          messages: result.messages,
          lastMessage: lastUserText(messages).slice(0, 120),
        });
        if (!saved) {
          console.error("[chat] failed to persist journey", journeyId);
        }
      } catch (error) {
        console.error("[chat] persistence error", error);
        await updateJourney(token, userId, journeyId, {
          status: "planning",
          lastMessage: lastUserText(messages).slice(0, 120),
          messages,
        }).catch(() => {});
      }
    });
  }

  return response;
}
