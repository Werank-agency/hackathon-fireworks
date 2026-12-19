import { NextRequest, NextResponse } from "next/server";
import { getAuthToken, getCurrentUser } from "@/lib/auth";
import {
  bookingTotal,
  buildBookingTickets,
  makeConfirmationCode,
  snapshotBookingItems,
} from "@/lib/booking-snapshot";
import { createBooking, loadBookings } from "@/lib/booking-store";
import type { JourneyPlan } from "@/lib/journey-types";

export async function GET() {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const bookings = await loadBookings(token, user.id);
  return NextResponse.json({ bookings });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  const token = await getAuthToken();
  if (!user || !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    journeyId?: string;
    plan?: JourneyPlan;
    cardLast4?: string;
    passengerName?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const plan = body.plan;
  if (!plan || !Array.isArray(plan.parts) || !plan.selections) {
    return NextResponse.json({ error: "Missing trip plan" }, { status: 400 });
  }

  const last4 = String(body.cardLast4 ?? "")
    .replace(/\D/g, "")
    .slice(-4);
  if (last4.length !== 4) {
    return NextResponse.json({ error: "Card details incomplete" }, { status: 400 });
  }

  const items = snapshotBookingItems(plan);
  if (!items.length) {
    return NextResponse.json({ error: "No trip items to book" }, { status: 400 });
  }

  const confirmationCode = makeConfirmationCode();
  const passenger =
    (typeof body.passengerName === "string" && body.passengerName.trim()) ||
    user.name?.trim() ||
    user.email?.split("@")[0] ||
    "Traveller";
  const tickets = buildBookingTickets({
    plan,
    items,
    confirmationCode,
    passenger,
  });

  const booking = await createBooking(token, user.id, {
    journeyId: typeof body.journeyId === "string" ? body.journeyId.slice(0, 40) : "",
    title: `${plan.origin} → ${plan.city}`.slice(0, 80),
    origin: plan.origin.slice(0, 80),
    city: plan.city.slice(0, 80),
    country: plan.country.slice(0, 80),
    nights: plan.nights,
    checkIn: plan.checkIn,
    checkOut: plan.checkOut,
    total: bookingTotal(items) || plan.total,
    confirmationCode,
    cardLast4: last4,
    items,
    tickets,
  });

  if (!booking) {
    return NextResponse.json({ error: "Could not save booking" }, { status: 500 });
  }
  return NextResponse.json({ booking });
}
