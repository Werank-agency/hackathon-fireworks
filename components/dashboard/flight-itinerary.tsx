"use client";

import { Plane, PlaneTakeoff, PlaneLanding } from "lucide-react";
import type { FlightLeg, FlightSegment } from "@/lib/journey-types";
import { cn } from "@/lib/utils";

/** "2027-01-16T07:15:00" -> "07:15" (local time as provided by the airline). */
function clock(iso: string | undefined): string {
  const match = /T(\d{2}:\d{2})/.exec(iso ?? "");
  return match ? match[1] : "";
}

/** "2027-01-16" -> "Sat 16 Jan". */
export function flightDayLabel(isoDate: string | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate ?? "");
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function durationLabel(minutes: number | undefined): string {
  if (!minutes || minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function parseDurationMinutes(text: string): number {
  const h = /(\d+)\s*h/i.exec(text);
  const m = /(\d+)\s*m/i.exec(text);
  return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

/**
 * Rebuilds flight legs from the compact detail string used by older saved
 * plans ("LON → LIS · 07:15–10:15 · 3h · return 18:50–21:35") so the itinerary
 * illustration and its take-off / landing icons also show on legacy journeys.
 */
export function legsFromDetail(
  detail: string | undefined,
  name: string | undefined,
  checkIn: string | undefined,
  checkOut: string | undefined,
): FlightLeg[] {
  if (!detail) return [];
  const match =
    /([A-Z]{3})\s*→\s*([A-Z]{3})\s*·\s*(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})\s*·\s*([0-9hm ]+?)(?:\s*·\s*return\s*(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2}))?/i.exec(
      detail,
    );
  if (!match) return [];
  const from = match[1].toUpperCase();
  const to = match[2].toUpperCase();
  const dep = match[3];
  const arr = match[4];
  const minutes = parseDurationMinutes(match[5]);
  const carrier = name?.split(" · ")[0]?.trim() || undefined;
  const at = (date: string | undefined, time: string) =>
    `${date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "1970-01-01"}T${time}:00`;

  const legs: FlightLeg[] = [
    {
      direction: "outbound",
      date: checkIn ?? "",
      durationMinutes: minutes,
      segments: [
        {
          fromCode: from,
          toCode: to,
          departAt: at(checkIn, dep),
          arriveAt: at(checkIn, arr),
          durationMinutes: minutes,
          carrier,
        },
      ],
    },
  ];
  if (match[6] && match[7]) {
    legs.push({
      direction: "return",
      date: checkOut ?? "",
      durationMinutes: minutes,
      segments: [
        {
          fromCode: to,
          toCode: from,
          departAt: at(checkOut, match[6]),
          arriveAt: at(checkOut, match[7]),
          durationMinutes: minutes,
          carrier,
        },
      ],
    });
  }
  return legs;
}

/** Minutes between two local ISO timestamps (no timezone conversion). */
function gapMinutes(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 60000));
}

/** One airport end of a leg: take-off / landing icon, big IATA code, city, time. */
function AirportEnd({
  code,
  city,
  name,
  time,
  align,
  role,
}: {
  code: string;
  city?: string;
  name?: string;
  time: string;
  align: "left" | "right";
  role: "takeoff" | "landing";
}) {
  const Icon = role === "takeoff" ? PlaneTakeoff : PlaneLanding;
  return (
    <div className={cn("min-w-0", align === "right" ? "text-right" : "text-left")}>
      <div
        className={cn(
          "flex items-center gap-1.5",
          align === "right" ? "justify-end" : "justify-start",
        )}
      >
        <span
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-full",
            role === "takeoff" ? "bg-lagoon text-white" : "bg-ink-100 text-lagoon-deep",
          )}
          title={role === "takeoff" ? "Take-off" : "Landing"}
        >
          <Icon aria-hidden="true" className="size-3" strokeWidth={2.4} />
        </span>
        <span className="font-display text-2xl leading-none font-semibold tracking-tight text-ink">
          {code}
        </span>
      </div>
      <div className="mt-0.5 text-[11px] leading-tight text-ink-3">
        {city || name || ""}
      </div>
      <div className="mt-1 font-mono text-[12px] font-semibold text-ink-2 tabular-nums">
        {time}
      </div>
    </div>
  );
}

/** A single nonstop segment drawn as a line with a plane in the middle. */
function SegmentLine({
  segment,
  compact = false,
}: {
  segment: FlightSegment;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <span className="relative h-px flex-1 bg-gradient-to-r from-lagoon/50 via-line-strong to-lagoon/50">
        <PlaneTakeoff
          className="absolute top-1/2 -left-0.5 size-3 -translate-y-1/2 bg-white text-lagoon"
          strokeWidth={2.4}
        />
        <Plane
          className="absolute top-1/2 left-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-white text-lagoon"
          strokeWidth={2.2}
        />
        <PlaneLanding
          className="absolute top-1/2 -right-0.5 size-3 -translate-y-1/2 bg-white text-lagoon"
          strokeWidth={2.4}
        />
      </span>
      {!compact && (
        <span className="shrink-0 rounded-full bg-white px-1.5 text-[10px] font-semibold text-ink-3 tabular-nums">
          {durationLabel(segment.durationMinutes)}
        </span>
      )}
    </div>
  );
}

/** Outbound or return card: header, take-off → landing route, connections if any. */
function LegCard({ leg, label }: { leg: FlightLeg; label: string }) {
  const first = leg.segments[0];
  const last = leg.segments[leg.segments.length - 1];
  const hasConnection = leg.segments.length > 1;
  const stopsLabel = hasConnection ? `${leg.segments.length - 1} stop${leg.segments.length > 2 ? "s" : ""}` : "Nonstop";

  return (
    <div className="rounded-xl border border-line bg-white p-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-lagoon-deep uppercase">
          {leg.direction === "outbound" ? (
            <PlaneTakeoff aria-hidden="true" className="size-3.5" />
          ) : (
            <PlaneLanding aria-hidden="true" className="size-3.5" />
          )}
          {label} · {flightDayLabel(leg.date)}
        </span>
        <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-semibold text-ink-2 tabular-nums">
          {durationLabel(leg.durationMinutes)} · {stopsLabel}
        </span>
      </div>

      {/* Main route: airport — line — airport */}
      <div className="mt-2.5 grid grid-cols-[auto_1fr_auto] items-center gap-2.5">
        <AirportEnd
          code={first.fromCode}
          city={first.fromCity}
          name={first.fromName}
          time={clock(first.departAt)}
          align="left"
          role="takeoff"
        />
        <div className="min-w-0">
          <SegmentLine segment={first} />
          {!hasConnection && (
            <div className="mt-1 text-center text-[10px] text-ink-3">
              {first.carrier ?? ""}
              {first.flightNumber ? ` · ${first.carrierCode ?? ""}${first.flightNumber}` : ""}
            </div>
          )}
        </div>
        <AirportEnd
          code={last.toCode}
          city={last.toCity}
          name={last.toName}
          time={clock(last.arriveAt)}
          align="right"
          role="landing"
        />
      </div>

      {/* Connections: each segment with layover time */}
      {hasConnection && (
        <ol className="mt-2.5 space-y-1.5 border-t border-line pt-2.5">
          {leg.segments.map((seg, index) => {
            const next = leg.segments[index + 1];
            const layover = next ? gapMinutes(seg.arriveAt, next.departAt) : 0;
            return (
              <li key={`${seg.fromCode}-${seg.toCode}-${seg.departAt}-${index}`}>
                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-cream font-mono text-[10px] font-semibold text-ink-2">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">
                    <span className="font-semibold text-ink">{seg.fromCode}</span>{" "}
                    <span className="inline-flex items-center gap-0.5 align-middle">
                      <PlaneTakeoff aria-hidden="true" className="size-3 text-lagoon" strokeWidth={2.4} />
                      <span className="font-mono tabular-nums">{clock(seg.departAt)}</span>
                    </span>
                    <span className="mx-1 text-ink-3">→</span>
                    <span className="font-semibold text-ink">{seg.toCode}</span>{" "}
                    <span className="inline-flex items-center gap-0.5 align-middle">
                      <PlaneLanding aria-hidden="true" className="size-3 text-lagoon" strokeWidth={2.4} />
                      <span className="font-mono tabular-nums">{clock(seg.arriveAt)}</span>
                    </span>
                    <span className="ml-1.5 text-ink-3">· {durationLabel(seg.durationMinutes)}</span>
                  </span>
                  {seg.carrier && (
                    <span className="hidden shrink-0 text-[10px] text-ink-3 sm:inline">
                      {seg.carrierCode ?? ""}
                      {seg.flightNumber ?? ""}
                    </span>
                  )}
                </div>
                {next && layover > 0 && (
                  <div className="mt-1 ml-7 inline-flex items-center gap-1.5 rounded-full bg-clay px-2 py-0.5 text-[10px] font-semibold text-lagoon-deep">
                    <span className="size-1.5 rounded-full bg-lagoon" />
                    {durationLabel(layover)} layover in {seg.toCity || seg.toCode}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** One compact row per leg: date · take-off → landing · duration (+ stops). */
function CompactLegRow({ leg }: { leg: FlightLeg }) {
  const hasConnection = leg.segments.length > 1;
  const stops = hasConnection
    ? `${leg.segments.length - 1} stop${leg.segments.length > 2 ? "s" : ""}`
    : "";
  // Route nodes: origin departure, then each arrival (intermediate stops show
  // their arrival time, so a connection reads LHR 16:40 → MUC 19:30 → LIS 23:30).
  const nodes = [
    { key: "origin", code: leg.segments[0].fromCode, time: clock(leg.segments[0].departAt) },
    ...leg.segments.map((seg, index) => ({
      key: `arr-${seg.toCode}-${index}`,
      code: seg.toCode,
      time: clock(seg.arriveAt),
    })),
  ];

  return (
    <li className="flex items-center gap-2 text-[11.5px] leading-tight">
      <span className="w-[4.4rem] shrink-0 text-[10px] font-semibold tracking-[0.05em] text-ink-3 uppercase">
        {flightDayLabel(leg.date)}
      </span>
      <span className="inline-flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-nowrap">
        <PlaneTakeoff aria-hidden="true" className="size-3 shrink-0 text-lagoon" strokeWidth={2.4} />
        {nodes.map((node, index) => (
          <span key={node.key} className="inline-flex items-center gap-1">
            {index > 0 && <span className="text-ink-3">→</span>}
            <span className="font-semibold text-ink">{node.code}</span>
            <span className="font-mono text-ink-2 tabular-nums">{node.time}</span>
          </span>
        ))}
        <PlaneLanding aria-hidden="true" className="ml-0.5 size-3 shrink-0 text-lagoon" strokeWidth={2.4} />
      </span>
      <span className="shrink-0 font-mono text-[10px] text-ink-3 tabular-nums">
        {durationLabel(leg.durationMinutes)}
        {stops ? ` · ${stops}` : ""}
      </span>
    </li>
  );
}

/**
 * Round-trip flight itinerary: outbound (take-off → landing) and return
 * (take-off → landing), with airport codes, city names, local times and any
 * connections + layovers.
 *
 * `compact` renders two slim rows (one per leg) for the option card; the full
 * card version with airports, cities, carrier and layovers is shown in the
 * expanded details.
 */
export function FlightItinerary({
  legs,
  className,
  compact = false,
}: {
  legs: FlightLeg[];
  className?: string;
  compact?: boolean;
}) {
  if (!legs.length) return null;
  if (compact) {
    return (
      <ul className={cn("space-y-1 rounded-lg bg-cream/70 px-2.5 py-2", className)}>
        {legs.map((leg) => (
          <CompactLegRow key={leg.direction} leg={leg} />
        ))}
      </ul>
    );
  }
  return (
    <div className={cn("grid gap-2", className)}>
      {legs.map((leg) => (
        <LegCard
          key={leg.direction}
          leg={leg}
          label={leg.direction === "outbound" ? "Outbound" : "Return"}
        />
      ))}
    </div>
  );
}
