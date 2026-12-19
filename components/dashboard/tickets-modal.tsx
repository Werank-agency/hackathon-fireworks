"use client";

import { useEffect } from "react";
import {
  BedDouble,
  Bus,
  Plane,
  Ticket,
  X,
} from "lucide-react";
import type { BookingSummary, BookingTicket } from "@/lib/booking-types";
import type { JourneyPartKey } from "@/lib/journey-types";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const KIND_META: Record<JourneyPartKey, { label: string; icon: typeof Plane }> = {
  flight: { label: "Flight", icon: Plane },
  stay: { label: "Stay", icon: BedDouble },
  transport: { label: "Transport", icon: Bus },
  experience: { label: "Experience", icon: Ticket },
};

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

function TicketCard({ ticket }: { ticket: BookingTicket }) {
  const meta = KIND_META[ticket.kind];
  const Icon = meta.icon;
  return (
    <article className="ticket-card overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between gap-3 bg-ink px-4 py-2.5 text-white">
        <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.14em] uppercase">
          <Icon aria-hidden="true" className="size-3.5" />
          {meta.label}
        </span>
        <span className="font-mono text-[11px] tracking-[0.12em]">
          {ticket.confirmationCode}
        </span>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">{ticket.title}</h3>
          <p className="mt-0.5 text-xs text-ink-3">{ticket.subtitle}</p>
          <p className="mt-2 text-[11px] font-medium text-ink-2">{ticket.dateLabel}</p>
          <ul className="mt-2 space-y-0.5">
            {ticket.details.map((line) => (
              <li key={line} className="text-[11px] text-ink-3">
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-dashed border-line bg-cream/70 px-3 py-2 text-right">
          <p className="text-[10px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
            Passenger
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">{ticket.passenger}</p>
        </div>
      </div>
    </article>
  );
}

export function TicketsModal({
  booking,
  onClose,
}: {
  booking: BookingSummary;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tickets-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-in flex max-h-[94svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white text-ink shadow-[0_30px_80px_-30px_rgb(30_22_17/0.45)] sm:max-h-[90svh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 pt-5 pb-4 sm:px-7">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
              Tickets
            </p>
            <h2
              id="tickets-title"
              className="mt-1 truncate font-display text-2xl font-semibold tracking-tight"
            >
              {booking.title}
            </h2>
            <p className="mt-1 text-xs text-ink-3">
              {booking.confirmationCode} · {money(booking.total)}
              {booking.cardLast4 ? ` · card •••• ${booking.cardLast4}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-cream hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <ScrollArea className="min-h-0 flex-1" viewportClassName="px-5 py-4 sm:px-7">
          <div className={cn("space-y-3")}>
            {booking.tickets.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} />
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
