import "server-only";

import PocketBase from "pocketbase";
import { getPocketBaseUrl } from "@/lib/auth";
import type {
  BookingItem,
  BookingSummary,
  BookingTicket,
} from "@/lib/booking-types";

type BookingRecordLike = {
  id: string;
  user?: string;
  journey?: string;
  title?: string;
  origin?: string;
  city?: string;
  country?: string;
  nights?: number;
  checkIn?: string;
  checkOut?: string;
  total?: number;
  status?: string;
  confirmationCode?: string;
  cardLast4?: string;
  items?: BookingItem[];
  tickets?: BookingTicket[];
  created?: string;
  updated?: string;
};

function clientWithToken(token: string) {
  const pb = new PocketBase(getPocketBaseUrl());
  pb.authStore.save(token, null);
  return pb;
}

export function bookingRecordToSummary(record: BookingRecordLike): BookingSummary {
  return {
    id: record.id,
    journeyId: record.journey ?? "",
    title: record.title?.trim() || "Untitled booking",
    origin: record.origin ?? "",
    city: record.city ?? "",
    country: record.country ?? "",
    nights: record.nights ?? 0,
    checkIn: record.checkIn ?? "",
    checkOut: record.checkOut ?? "",
    total: record.total ?? 0,
    status: record.status ?? "confirmed",
    confirmationCode: record.confirmationCode ?? "",
    cardLast4: record.cardLast4 ?? "",
    items: Array.isArray(record.items) ? record.items : [],
    tickets: Array.isArray(record.tickets) ? record.tickets : [],
    created: record.created ?? record.updated ?? new Date().toISOString(),
  };
}

export async function loadBookings(
  token: string,
  userId: string,
): Promise<BookingSummary[]> {
  const pb = clientWithToken(token);
  try {
    const records = await pb.collection("bookings").getFullList<BookingRecordLike>({
      filter: pb.filter("user = {:user}", { user: userId }),
      requestKey: null,
    });
    return records
      .map(bookingRecordToSummary)
      .sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""));
  } catch (error) {
    console.error("[bookings] loadBookings failed", error);
    return [];
  }
}

export async function createBooking(
  token: string,
  userId: string,
  data: {
    journeyId?: string;
    title: string;
    origin: string;
    city: string;
    country: string;
    nights: number;
    checkIn?: string;
    checkOut?: string;
    total: number;
    confirmationCode: string;
    cardLast4: string;
    items: BookingItem[];
    tickets: BookingTicket[];
  },
): Promise<BookingSummary | null> {
  const pb = clientWithToken(token);
  try {
    const record = await pb.collection("bookings").create<BookingRecordLike>({
      user: userId,
      journey: data.journeyId ?? "",
      title: data.title,
      origin: data.origin,
      city: data.city,
      country: data.country,
      nights: data.nights,
      checkIn: data.checkIn ?? "",
      checkOut: data.checkOut ?? "",
      total: data.total,
      status: "confirmed",
      confirmationCode: data.confirmationCode,
      cardLast4: data.cardLast4,
      items: data.items,
      tickets: data.tickets,
    });
    return bookingRecordToSummary(record);
  } catch (error) {
    console.error("[bookings] createBooking failed", error);
    return null;
  }
}
