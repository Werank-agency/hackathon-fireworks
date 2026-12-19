import { todayISO } from "@/lib/dates";
import type { BookingSummary } from "@/lib/booking-types";

export type BookingPhase = "active" | "upcoming" | "past";

export function bookingPhase(
  booking: BookingSummary,
  today = todayISO(),
): BookingPhase {
  const start = booking.checkIn || "";
  const end = booking.checkOut || booking.checkIn || "";
  if (end && end < today) return "past";
  if (start && start <= today && (!end || end >= today)) return "active";
  return "upcoming";
}

export function isOpenBooking(booking: BookingSummary, today = todayISO()) {
  return bookingPhase(booking, today) !== "past";
}

export function sortOpenBookings(bookings: BookingSummary[]) {
  return [...bookings].sort((a, b) => {
    const phaseRank = (booking: BookingSummary) =>
      bookingPhase(booking) === "active" ? 0 : 1;
    const rank = phaseRank(a) - phaseRank(b);
    if (rank !== 0) return rank;
    return (a.checkIn || a.created).localeCompare(b.checkIn || b.created);
  });
}

export function sortPastBookings(bookings: BookingSummary[]) {
  return [...bookings].sort((a, b) =>
    (b.checkOut || b.checkIn || b.created).localeCompare(
      a.checkOut || a.checkIn || a.created,
    ),
  );
}

export function formatBookedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}
