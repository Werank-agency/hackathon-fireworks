import { NextRequest, NextResponse } from "next/server";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { createJourney, loadJourneys } from "@/lib/journey-store";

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
  return NextResponse.json({ journey });
}
