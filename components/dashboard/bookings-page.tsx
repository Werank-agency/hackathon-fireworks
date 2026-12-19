"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Ticket,
} from "lucide-react";
import { BrandLogo } from "@/components/auth/brand-logo";
import { TicketsModal } from "@/components/dashboard/tickets-modal";
import {
  bookingPhase,
  formatBookedAt,
  sortOpenBookings,
  sortPastBookings,
} from "@/lib/booking-status";
import type { BookingSummary } from "@/lib/booking-types";
import { formatDateRange } from "@/lib/dates";
import { cn } from "@/lib/utils";

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

function tripDates(booking: BookingSummary) {
  if (booking.checkIn && booking.checkOut) {
    const range = formatDateRange(booking.checkIn, booking.checkOut);
    if (range) return range;
  }
  return booking.nights
    ? `${booking.nights} night${booking.nights === 1 ? "" : "s"}`
    : "Dates to confirm";
}

function phaseCopy(booking: BookingSummary) {
  const phase = bookingPhase(booking);
  if (phase === "active") return "Happening now";
  if (phase === "upcoming") return "Upcoming";
  return "Completed";
}

function BookingCard({
  booking,
  onOpen,
}: {
  booking: BookingSummary;
  onOpen: (booking: BookingSummary) => void;
}) {
  const phase = bookingPhase(booking);
  const open = phase !== "past";

  return (
    <button
      type="button"
      onClick={() => onOpen(booking)}
      className={cn(
        "focus-ring w-full overflow-hidden rounded-2xl border text-left transition-colors",
        open
          ? "border-lagoon/25 bg-white shadow-[0_10px_30px_-24px_rgb(11_126_108/0.55)] hover:border-lagoon/50"
          : "border-line bg-ink-50/80 hover:border-line-strong",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-3 px-4 py-2.5",
          open ? "bg-lagoon text-white" : "bg-ink-100 text-ink-3",
        )}
      >
        <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.14em] uppercase">
          <Ticket aria-hidden="true" className="size-3.5" />
          {phaseCopy(booking)}
        </span>
        <span
          className={cn(
            "font-mono text-[11px] tracking-[0.1em]",
            open ? "text-white" : "text-ink-3",
          )}
        >
          {booking.confirmationCode}
        </span>
      </div>
      <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <h3
            className={cn(
              "font-display text-lg font-semibold tracking-tight",
              open ? "text-ink" : "text-ink-2",
            )}
          >
            {booking.title || `${booking.origin} → ${booking.city}`}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden="true" className="size-3.5 text-lagoon" />
              {booking.city}
              {booking.country ? `, ${booking.country}` : ""}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-3.5 text-lagoon" />
              {tripDates(booking)}
            </span>
          </p>
          <p className="mt-2 text-[11px] text-ink-3">
            Booked {formatBookedAt(booking.created)}
            {booking.cardLast4 ? ` · card •••• ${booking.cardLast4}` : ""}
          </p>
          {booking.items.length > 0 && (
            <p className="mt-2 truncate text-[11px] text-ink-2">
              {booking.items.map((item) => item.name).join(" · ")}
            </p>
          )}
        </div>
        <div className="flex items-end justify-between gap-4 sm:flex-col sm:items-end">
          <p
            className={cn(
              "font-price text-xl font-semibold tabular-nums",
              open ? "text-ink" : "text-ink-3",
            )}
          >
            {money(booking.total)}
          </p>
          <span
            className={cn(
              "text-[11px] font-semibold",
              open ? "text-lagoon-deep" : "text-ink-3",
            )}
          >
            View tickets
          </span>
        </div>
      </div>
    </button>
  );
}

function BookingSection({
  title,
  description,
  bookings,
  empty,
  onOpen,
}: {
  title: string;
  description: string;
  bookings: BookingSummary[];
  empty: string;
  onOpen: (booking: BookingSummary) => void;
}) {
  return (
    <section>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            {title}
          </h2>
          <p className="mt-1 text-sm text-ink-3">{description}</p>
        </div>
        <span className="rounded-full border border-line bg-white px-2.5 py-1 font-price text-xs font-semibold text-ink-2 tabular-nums">
          {bookings.length}
        </span>
      </div>
      <div className="mt-4 space-y-3">
        {bookings.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-white/70 px-4 py-8 text-center text-sm text-ink-3">
            {empty}
          </p>
        ) : (
          bookings.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onOpen={onOpen} />
          ))
        )}
      </div>
    </section>
  );
}

export function BookingsPage({
  bookings,
}: {
  bookings: BookingSummary[];
}) {
  const [openBooking, setOpenBooking] = useState<BookingSummary | null>(null);
  const upcoming = useMemo(
    () => sortOpenBookings(bookings.filter((booking) => bookingPhase(booking) !== "past")),
    [bookings],
  );
  const past = useMemo(
    () => sortPastBookings(bookings.filter((booking) => bookingPhase(booking) === "past")),
    [bookings],
  );

  return (
    <div className="min-h-screen bg-cream text-ink">
      <header className="border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLogo />
          <Link
            href="/dashboard"
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-2 hover:bg-cream hover:text-ink"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Journeys
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
          Your trips
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">
          Bookings
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-3">
          Upcoming and active trips stay at the top. Completed trips move into
          the history below, with the date each booking was made.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-lagoon/20 bg-white px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-lagoon-deep uppercase">
              Upcoming
            </p>
            <p className="mt-1 font-price text-2xl font-semibold tabular-nums">
              {upcoming.length}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-white px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Past
            </p>
            <p className="mt-1 font-price text-2xl font-semibold text-ink-2 tabular-nums">
              {past.length}
            </p>
          </div>
        </div>

        <div className="mt-10 space-y-12">
          <BookingSection
            title="Upcoming and active"
            description="Trips that are underway or still ahead."
            bookings={upcoming}
            empty="No upcoming bookings. Plan a journey and confirm it to see it here."
            onOpen={setOpenBooking}
          />
          <BookingSection
            title="Past bookings"
            description="Trips whose travel dates have already passed."
            bookings={past}
            empty="No past bookings yet."
            onOpen={setOpenBooking}
          />
        </div>
      </main>

      {openBooking && (
        <TicketsModal
          booking={openBooking}
          onClose={() => setOpenBooking(null)}
        />
      )}
    </div>
  );
}
