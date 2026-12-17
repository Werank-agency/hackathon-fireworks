import { NextRequest, NextResponse } from "next/server";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import { deleteJourney, updateJourney } from "@/lib/journey-store";
import type { JourneyPlan, JourneyUIMessage } from "@/lib/journey-types";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  let body: {
    title?: string;
    origin?: string;
    country?: string;
    city?: string;
    nights?: number;
    budget?: number;
    plan?: JourneyPlan | null;
    messages?: JourneyUIMessage[];
    lastMessage?: string;
    status?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const journey = await updateJourney(token, user.id, id, {
    title: body.title?.slice(0, 80),
    origin: body.origin?.slice(0, 80),
    country: body.country?.slice(0, 80),
    city: body.city?.slice(0, 80),
    nights: typeof body.nights === "number" ? body.nights : undefined,
    budget: typeof body.budget === "number" ? body.budget : undefined,
    plan: body.plan,
    messages: body.messages,
    lastMessage: body.lastMessage?.slice(0, 160),
    status: body.status,
  });
  if (!journey) {
    return NextResponse.json({ error: "Journey not found" }, { status: 404 });
  }
  return NextResponse.json({ journey });
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const ok = await deleteJourney(token, user.id, id);
  if (!ok) {
    return NextResponse.json({ error: "Journey not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
