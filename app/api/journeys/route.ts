import { NextRequest, NextResponse } from "next/server";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { createJourney, loadJourneys, updateJourney } from "@/lib/journey-store";
import type { JourneyUIMessage } from "@/lib/journey-types";

export async function GET() {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const journeys = await loadJourneys(token, user.id);
  return NextResponse.json({ journeys });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let title = "New journey";
  let origin: string | undefined;
  let country: string | undefined;
  let city: string | undefined;
  let nights: number | undefined;
  let budget: number | undefined;
  let firstMessage: string | undefined;
  try {
    const body = await request.json();
    if (typeof body.title === "string" && body.title.trim()) {
      title = body.title.trim().slice(0, 80);
    }
    if (typeof body.origin === "string") origin = body.origin.trim().slice(0, 80);
    if (typeof body.country === "string") country = body.country.trim().slice(0, 80);
    if (typeof body.city === "string") city = body.city.trim().slice(0, 80);
    if (typeof body.nights === "number") nights = body.nights;
    if (typeof body.budget === "number") budget = body.budget;
    if (typeof body.firstMessage === "string" && body.firstMessage.trim()) {
      firstMessage = body.firstMessage.trim().slice(0, 2000);
    }
  } catch {
    // Use defaults.
  }
  const journey = await createJourney(token, user.id, {
    title,
    origin,
    country,
    city,
    nights,
    budget,
  });
  if (!journey) {
    return NextResponse.json({ error: "Could not create journey" }, { status: 500 });
  }

  // Seed the prompt so the journey stays visible + glowing while the chat
  // stream (with live research steps) runs. Completion is handled by /api/chat.
  if (firstMessage) {
    const userMessage: JourneyUIMessage = {
      id: `user-${Date.now().toString(36)}`,
      role: "user",
      parts: [{ type: "text", text: firstMessage }],
    };
    await updateJourney(token, user.id, journey.id, {
      status: "planning",
      lastMessage: firstMessage.slice(0, 120),
      messages: [userMessage],
    }).catch(() => {});
    return NextResponse.json({
      journey: {
        ...journey,
        status: "planning",
        lastMessage: firstMessage.slice(0, 120),
        messages: [userMessage],
      },
    });
  }

  return NextResponse.json({ journey });
}
