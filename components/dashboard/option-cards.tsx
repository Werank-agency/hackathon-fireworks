"use client";

import { useState, type ReactNode } from "react";
import {
  BedDouble,
  Bus,
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  LoaderCircle,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import type {
  JourneyOption,
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
} from "@/lib/journey-types";
import { experienceIdsOf, roomOf } from "@/lib/journey-engine";
import { formatOriginalAmount } from "@/lib/inventory/currency";
import { RollingNumber } from "@/components/dashboard/rolling-number";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FlightItinerary,
  legsFromDetail,
} from "@/components/dashboard/flight-itinerary";
import { StayMap } from "@/components/dashboard/stay-map";
import { PhotoGallery } from "@/components/dashboard/photo-gallery";
import { cn } from "@/lib/utils";

/**
 * Fallback notices are hidden for now
 * during the demo — flip to true to show them again on the option board.
 */
const SHOW_LIVE_NOTES = false;

const PART_ICONS: Record<JourneyPartKey, typeof Plane> = {
  flight: Plane,
  transport: Bus,
  stay: BedDouble,
  experience: Ticket,
};

/** Small honest label showing where an option's price came from. */
function SourceBadge({ option }: { option: JourneyOption }) {
  if (option.source === "live") {
    const label = "Live";
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] whitespace-nowrap text-ink-800 uppercase">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-ink-800" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-surface-muted px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] whitespace-nowrap text-ink-3 uppercase">
      Illustrative
    </span>
  );
}

/** Image with a graceful placeholder when there is no photo or it fails to load. */
function OptionImage({
  option,
  partKey,
  src: srcOverride,
  className,
}: {
  option: JourneyOption;
  partKey: JourneyPartKey;
  src?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = srcOverride ?? option.image ?? option.images?.[0];
  const Icon = PART_ICONS[partKey];

  if (!src || failed) {
    return (
      <span
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-clay via-cream to-ink-100 text-lagoon-deep/60",
          className,
        )}
      >
        <Icon aria-hidden="true" className="size-7" />
        {option.source === "live" && (
          <span className="text-[9px] font-semibold tracking-[0.12em] uppercase">No photo</span>
        )}
      </span>
    );
  }

  if (option.imageFit === "contain") {
    return (
      <span className={cn("flex items-center justify-center bg-white p-5", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span className={cn("block overflow-hidden bg-clay", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />
    </span>
  );
}

/** Room-rate picker for a live stay: every room + board combination with prices. */
function RoomList({
  option,
  budgetLeftForRooms,
  busy,
  onSelectRoom,
}: {
  option: JourneyOption;
  budgetLeftForRooms: number;
  busy: boolean;
  onSelectRoom: (optionId: string, roomId: string) => void;
}) {
  const rooms = option.rooms ?? [];
  if (rooms.length === 0) return null;
  const selectedRoom = roomOf(option);
  const cheapest = rooms[0]?.price ?? 0;

  return (
    <div className="border-t border-lagoon/40 bg-lagoon-50/40 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-lagoon-deep uppercase">
          <span className="grid size-4 place-items-center rounded-full bg-lagoon text-[9px] font-bold text-white">
            2
          </span>
          Step 2 · Choose your room · {rooms.length} {rooms.length === 1 ? "option" : "options"}
        </p>
        <span className="text-[11px] text-ink-3">
          Prices are for the whole stay, from {money(cheapest)}
        </span>
      </div>
      <div className="mt-2.5 space-y-2">
        {rooms.map((room) => {
          const isCurrent = selectedRoom?.id === room.id;
          const fits = room.price <= budgetLeftForRooms || isCurrent;
          const disabled = busy || !fits;
          const extra = room.price - cheapest;
          return (
            <div
              key={room.id}
              className={cn(
                "flex items-stretch gap-3 overflow-hidden rounded-xl border bg-white transition-colors",
                isCurrent
                  ? "border-lagoon shadow-[0_0_0_1px_var(--lagoon)]"
                  : "border-line",
              )}
            >
              <div className="hidden w-20 shrink-0 sm:block">
                <OptionImage
                  option={option}
                  partKey="stay"
                  src={room.images?.[0] ?? option.image ?? option.images?.[0]}
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1 py-2.5 pl-3 sm:pl-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-ink">{room.name}</span>
                  {room.rateType === "RECHECK" && (
                    <span className="rounded-full bg-cream px-1.5 py-0.5 text-[9px] font-semibold text-ink-3 uppercase">
                      Rechecked
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                    {room.board}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      room.cancellation === "Free cancellation"
                        ? "bg-ink-100 text-ink-800"
                        : "bg-cream text-ink-3",
                    )}
                  >
                    {room.cancellation}
                  </span>
                  {room.maxAdults ? (
                    <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-medium text-ink-3">
                      Up to {room.maxAdults} adult{room.maxAdults === 1 ? "" : "s"}
                      {room.maxChildren ? ` + ${room.maxChildren} child${room.maxChildren === 1 ? "" : "ren"}` : ""}
                    </span>
                  ) : null}
                </div>
                {room.features?.length ? (
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-ink-3">
                    {room.features.slice(0, 5).join(" · ")}
                  </p>
                ) : null}
                {extra > 0 && !isCurrent && (
                  <p className="mt-1 text-[10.5px] font-medium text-ink-3">
                    +{money(extra)} vs cheapest room
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end justify-center gap-1 py-2.5 pr-3 text-right">
                <div className="font-price text-base leading-none font-semibold text-ink tabular-nums">
                  {money(room.price)}
                </div>
                {room.currency !== "USD" && (
                  <div className="text-[9.5px] leading-tight text-ink-3">
                    {formatOriginalAmount(room.originalPrice, room.currency)} {room.currency}
                  </div>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectRoom(option.id, room.id)}
                  className={cn(
                    "focus-ring mt-0.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
                    isCurrent
                      ? "bg-lagoon text-white"
                      : disabled
                        ? "cursor-not-allowed bg-surface-muted text-ink-4"
                        : "bg-ink text-white hover:bg-ink-800",
                  )}
                >
                  {isCurrent ? (
                    <>
                      <Check aria-hidden="true" className="size-3" />
                      Selected
                    </>
                  ) : fits ? (
                    "Choose room"
                  ) : (
                    "Over budget"
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Compact itinerary for routed airport transfers (home ↔ airport, airport ↔ hotel). */
function TransferItinerary({ option }: { option: JourneyOption }) {
  const legs = option.transferLegs ?? [];
  if (!legs.length) return null;
  const dayLabel = (iso: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!match) return iso;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(date);
  };
  const timeLabel = (iso: string) => /T(\d{2}:\d{2})/.exec(iso)?.[1] ?? "";
  const groups: Array<{ key: "outbound" | "return"; title: string; legs: typeof legs }> = [
    { key: "outbound", title: "Outbound", legs: legs.filter((l) => l.direction === "outbound") },
    { key: "return", title: "Return", legs: legs.filter((l) => l.direction === "return") },
  ];
  return (
    <div className="space-y-1.5 rounded-xl border border-line bg-cream/40 p-2.5">
      {groups.map((group) =>
        group.legs.length ? (
          <div key={group.key} className="space-y-1">
            <p className="text-[9px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
              {group.title} · {dayLabel(group.legs[0].dateTime)}
            </p>
            {group.legs.map((leg, index) => (
              <div key={`${leg.route}-${index}`} className="flex items-center gap-2 text-[11.5px]">
                <span className="inline-flex w-11 shrink-0 items-center gap-1 font-mono text-[10.5px] font-semibold text-ink-2 tabular-nums">
                  <Clock aria-hidden="true" className="size-3 text-lagoon" />
                  {timeLabel(leg.dateTime)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{leg.route}</span>
                  <span className="block truncate text-[10.5px] text-ink-3">
                    {leg.service}
                    {leg.vehicle ? ` · ${leg.vehicle}` : ""}
                  </span>
                </span>
              </div>
            ))}
          </div>
        ) : null,
      )}
    </div>
  );
}

/** Detailed facts panel shown when a card is expanded. */
function OptionDetails({
  option,
  extra,
}: {
  option: JourneyOption;
  extra?: ReactNode;
}) {
  const facts = option.facts ?? [];
  const hasAnything =
    facts.length > 0 ||
    option.description ||
    option.highlights?.length ||
    option.included?.length ||
    option.excluded?.length ||
    (option.images?.length ?? 0) > 1 ||
    Boolean(extra);

  if (!hasAnything) return null;

  return (
    <div className="border-t border-line bg-cream/40 px-5 py-4">
      {extra && <div className="mb-4">{extra}</div>}
      <div className="grid gap-4 sm:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 space-y-3">
          {option.description && (
            <div>
              <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">About</p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed whitespace-pre-line text-ink-2">
                {option.description}
              </p>
            </div>
          )}

          {option.highlights?.length ? (
            <div>
              <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                Highlights
              </p>
              <ul className="mt-1.5 space-y-1">
                {option.highlights.map((item, index) => (
                  <li key={`highlight-${index}-${item}`} className="flex items-start gap-1.5 text-[12px] leading-snug text-ink-2">
                    <Sparkles aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-lagoon" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-3">
          {facts.length > 0 && (
            <dl className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={`${fact.label}-${fact.value}`} className="min-w-0 rounded-lg bg-white px-2.5 py-1.5">
                  <dt className="text-[9px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
                    {fact.label}
                  </dt>
                  <dd className="mt-0.5 text-[12px] leading-snug font-medium break-words text-ink-2">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {option.included?.length || option.excluded?.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {option.included?.length ? (
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-800 uppercase">
                    Included
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {option.included.map((item, index) => (
                      <li key={`in-${index}-${item}`} className="flex items-start gap-1 text-[11.5px] leading-snug text-ink-2">
                        <Check aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-ink-700" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {option.excluded?.length ? (
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                    Not included
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {option.excluded.map((item, index) => (
                      <li key={`out-${index}-${item}`} className="flex items-start gap-1 text-[11.5px] leading-snug text-ink-3">
                        <X aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-ink-4" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {option.images && option.images.length > 1 && (
        <div className="mt-4">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">Photos</p>
          <ScrollArea
            orientation="horizontal"
            className="mt-1.5"
            viewportClassName="pb-3"
          >
            <div className="flex w-max gap-2">
              {option.images.map((src, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${src}-${index}`}
                  src={src}
                  alt=""
                  loading="lazy"
                  className="h-16 w-24 shrink-0 rounded-lg border border-line object-cover"
                />
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

export type PendingPick = { part: JourneyPartKey; optionId: string } | null;
export type PickAction = "select" | "add" | "remove";

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

/** Total spent on a part (experiences can include several options). */
function spentOnPart(plan: JourneyPlan, key: JourneyPartKey) {
  const part = plan.parts.find((p) => p.key === key);
  if (!part) return 0;
  if (key === "experience") {
    return experienceIdsOf(plan.selections).reduce(
      (sum, id) => sum + (part.options.find((o) => o.id === id)?.price ?? 0),
      0,
    );
  }
  const option = part.options.find((o) => o.id === plan.selections[key]);
  return option?.price ?? 0;
}

/**
 * Persistent, tabbed option picker that lives in the chat.
 * Stays mounted while options are being applied so the user never loses their
 * place: each tab shows the current pick, its price and progress at a glance.
 * Experiences can be multi-selected when the budget allows.
 */
export function TripOptionsBoard({
  plan,
  activePart,
  onActivePart,
  onAmend,
  onSelectRoom,
  onBookNow,
  busy,
  pendingPick,
}: {
  plan: JourneyPlan;
  activePart: JourneyPartKey;
  onActivePart: (part: JourneyPartKey) => void;
  onAmend: (part: JourneyPartKey, optionId: string, action?: PickAction) => void;
  onSelectRoom?: (optionId: string, roomId: string) => void;
  onBookNow?: () => void;
  busy: boolean;
  pendingPick: PendingPick;
}) {
  const active = plan.parts.find((p) => p.key === activePart) ?? plan.parts[0];
  const [transportFilter, setTransportFilter] = useState<"all" | "transfer" | "car-hire">("all");
  const [sortBy, setSortBy] = useState<"price" | "rating">("price");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showOverBudget, setShowOverBudget] = useState(false);
  if (!active) return null;

  const order = plan.parts.map((p) => p.key);
  const activeIndex = order.indexOf(active.key);
  const nextKey = order[(activeIndex + 1) % order.length];
  const nextPart = plan.parts.find((p) => p.key === nextKey);
  const isLastStep = activeIndex === order.length - 1;
  const left = plan.budget - plan.total;
  const isExperienceTab = active.key === "experience";
  const isTransportTab = active.key === "transport";
  const hasCarHire = isTransportTab && active.options.some((o) => o.category === "car-hire");
  const hasTransferLegs = isTransportTab && active.options.some((o) => (o.transferLegs?.length ?? 0) > 0);
  const filteredOptions =
    isTransportTab && transportFilter !== "all"
      ? active.options.filter((o) => o.category === transportFilter)
      : active.options;
  const liveNotes = SHOW_LIVE_NOTES ? (plan.live?.notes ?? []) : [];

  const selectedExperienceIds = experienceIdsOf(plan.selections);

  const spentElsewhere = (part: JourneyPart) =>
    plan.parts.reduce((sum, other) => {
      if (other.key === part.key) return sum;
      return sum + spentOnPart(plan, other.key);
    }, 0);

  const activeSpent = spentOnPart(plan, active.key);
  const activeCount = isExperienceTab
    ? selectedExperienceIds.length
    : active.options.some((o) => o.id === plan.selections[active.key])
      ? 1
      : 0;

  /** Spend on the other parts + the selected experiences excluding `optionId`. */
  const otherSpendFor = (optionId: string) => {
    const otherParts = spentElsewhere(active);
    if (!isExperienceTab) return otherParts;
    const otherSelected = selectedExperienceIds
      .filter((id) => id !== optionId)
      .reduce((sum, id) => sum + (active.options.find((o) => o.id === id)?.price ?? 0), 0);
    return otherParts + otherSelected;
  };

  const isSelectedOption = (option: JourneyOption) =>
    isExperienceTab
      ? selectedExperienceIds.includes(option.id)
      : option.id === plan.selections[active.key];

  const fitsOption = (option: JourneyOption) =>
    otherSpendFor(option.id) + option.price <= plan.budget;

  // Budget-aware list: affordable options are shown; anything that cannot fit is
  // folded away behind a toggle instead of sitting there locked.
  const affordable = filteredOptions.filter((o) => isSelectedOption(o) || fitsOption(o));
  const overBudget = filteredOptions.filter((o) => !isSelectedOption(o) && !fitsOption(o));
  const rank = (option: JourneyOption) => {
    if (sortBy === "rating") {
      const blob = [...(option.meta ?? []), option.detail ?? ""].join(" ");
      const match = blob.match(/(\d+(?:\.\d+)?)\s*(?:\/\s*5|★)/);
      return match ? -Number(match[1]) : 0;
    }
    return option.price;
  };
  const sortedAffordable = [...affordable].sort((a, b) => rank(a) - rank(b));
  const visibleOptions = showOverBudget ? [...sortedAffordable, ...overBudget] : sortedAffordable;

  return (
    <div className="card-shadow rounded-3xl border border-line bg-white">
      {/* Sticky controls: budget, part tabs, and sort stay reachable while scrolling options */}
      <div className="sticky top-0 z-20 rounded-t-3xl border-b border-line bg-white/95 shadow-[0_10px_28px_-18px_rgb(30_22_17/0.45)] backdrop-blur-md">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-clay text-lagoon-deep">
              <Sparkles aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[15px] font-semibold text-ink">
                Your trip options
              </span>
              <span className="block text-xs text-ink-3">
                Only options that fit your budget are shown — the total updates live
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-ink px-3 py-1.5 font-price text-xs font-semibold text-white tabular-nums">
              <RollingNumber value={plan.total} />
              <span className="font-sans font-normal text-on-dark-subtle"> of {money(plan.budget)}</span>
            </span>
            <span
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums",
                left >= 0 ? "bg-ink-100 text-ink-800" : "bg-clay text-lagoon-deep",
              )}
            >
              {left >= 0 ? `${money(left)} left` : `${money(Math.abs(left))} over`}
            </span>
          </div>
        </div>

        {/* Step tabs */}
        <div className="grid grid-cols-2 gap-2 border-t border-line bg-cream/50 p-2.5 sm:grid-cols-4">
          {plan.parts.map((part, index) => {
            const Icon = PART_ICONS[part.key];
            const isExp = part.key === "experience";
            const selected = part.options.find((o) => o.id === plan.selections[part.key]);
            const expCount = isExp ? selectedExperienceIds.length : 0;
            const expNames = isExp
              ? selectedExperienceIds
                  .map((id) => part.options.find((o) => o.id === id)?.name)
                  .filter(Boolean)
              : [];
            const title = isExp
              ? expNames.length > 1
                ? `${expNames[0]} +${expNames.length - 1} more`
                : (expNames[0] ?? selected?.name ?? "Choose an option")
              : (selected?.name ?? "Choose an option");
            const isActive = part.key === active.key;
            const isUpdating = busy && pendingPick?.part === part.key;
            return (
              <button
                key={part.key}
                type="button"
                onClick={() => {
                  onActivePart(part.key);
                  setExpandedId(null);
                  setShowOverBudget(false);
                }}
                aria-pressed={isActive}
                className={cn(
                  "focus-ring rounded-2xl border px-3 py-2.5 text-left transition-all",
                  isActive
                    ? "border-lagoon/50 bg-white shadow-[0_8px_20px_-14px_rgb(180_71_31/0.55)]"
                    : "border-transparent bg-transparent hover:border-line hover:bg-white/70",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
                    <span className="font-price text-[10px] font-semibold text-ink-4 tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <Icon aria-hidden="true" className="size-3" />
                    {part.label}
                  </span>
                  {isUpdating ? (
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-lagoon" />
                  ) : (
                    <span
                      className={cn(
                        "grid size-4 place-items-center rounded-full",
                        isActive ? "bg-lagoon text-white" : "bg-ink-100 text-ink-800",
                      )}
                    >
                      {isExp && expCount > 1 ? (
                        <span className="font-mono text-[8px] leading-none font-bold">{expCount}</span>
                      ) : (
                        <Check aria-hidden="true" className="size-2.5" />
                      )}
                    </span>
                  )}
                </span>
                <span className="mt-1.5 block truncate text-[13px] font-semibold text-ink">{title}</span>
                <span className="mt-1 flex items-center justify-between text-[11px] text-ink-3">
                  <span className="font-price font-semibold text-ink-2 tabular-nums">
                    {money(spentOnPart(plan, part.key))}
                  </span>
                  {isActive && (
                    <span className="text-[10px] font-semibold text-lagoon-deep">Viewing</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Multi-select hint for experiences */}
        {isExperienceTab && (
          <div className="flex items-center justify-between gap-2 border-t border-line bg-ink-100/70 px-5 py-2.5">
            <span className="text-[11.5px] font-medium text-ink-800">
              {selectedExperienceIds.length > 1
                ? `${selectedExperienceIds.length} experiences selected · tap one to remove it`
                : "You can pick more than one experience if your budget allows"}
            </span>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 font-price text-[10px] font-semibold text-ink-3 tabular-nums">
              {money(activeSpent)} of {money(plan.budget)} budget
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">
          <span className="text-[11.5px] text-ink-3">
            {visibleOptions.length} {active.label.toLowerCase()}
            {visibleOptions.length === 1 ? "" : "s"} · sorted by {sortBy}
            {left > 0 ? ` · ${money(left)} still open` : ""}
          </span>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "price", label: "Price" },
                { id: "rating", label: "Rating" },
              ] as const
            ).map((choice) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => setSortBy(choice.id)}
                aria-pressed={sortBy === choice.id}
                className={cn(
                  "focus-ring rounded-full border px-3 py-1 text-[11.5px] font-semibold",
                  sortBy === choice.id
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-ink-2 hover:border-ink/30",
                )}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transportation sub-filter: transfers vs car hire */}
        {isTransportTab && hasTransferLegs && hasCarHire && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-2.5">
            <span className="mr-1 text-[10px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
              Show
            </span>
            {(
              [
                { id: "all", label: "All transportation", icon: Bus },
                { id: "transfer", label: "Airport transfers", icon: Bus },
                { id: "car-hire", label: "Car hire", icon: CarFront },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTransportFilter(id)}
                aria-pressed={transportFilter === id}
                className={cn(
                  "focus-ring inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors",
                  transportFilter === id
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-ink-3 hover:border-lagoon/40 hover:text-lagoon-deep",
                )}
              >
                <Icon aria-hidden="true" className="size-3" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Fallback notice when live inventory is unavailable for a part */}
      {liveNotes.length > 0 && (
        <div className="border-t border-line bg-clay/50 px-5 py-2.5">
          <ul className="space-y-0.5">
            {liveNotes.slice(0, 3).map((note) => (
              <li key={note} className="text-[11.5px] leading-snug text-lagoon-deep">
                {note}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Option cards for the active step — horizontal, one per row for room to breathe */}
      <div className="space-y-3 rounded-b-3xl border-t border-line bg-cream/20 p-4">
        {visibleOptions.map((option) => {
          const isSelected = isSelectedOption(option);
          const totalIfPicked = otherSpendFor(option.id) + option.price;
          const fits = totalIfPicked <= plan.budget;
          const onlyExperience = isExperienceTab && isSelected && selectedExperienceIds.length <= 1;
          const disabled = busy || (!fits && !isSelected) || onlyExperience;
          const meta = option.meta ?? [];
          const isPending =
            busy && pendingPick?.part === active.key && pendingPick.optionId === option.id;
          const action: PickAction = isExperienceTab
            ? isSelected
              ? "remove"
              : "add"
            : "select";
          const isExpanded = expandedId === option.id;
          const hasRooms = active.key === "stay" && (option.rooms?.length ?? 0) > 0;
          const flightLegs =
            active.key === "flight"
              ? option.flightLegs?.length
                ? option.flightLegs
                : legsFromDetail(option.detail, option.name, plan.checkIn, plan.checkOut)
              : [];
          const hasFlightLegs = flightLegs.length > 0;
          const hasDetails = Boolean(
            option.description ||
              option.facts?.length ||
              option.highlights?.length ||
              option.included?.length ||
              option.excluded?.length ||
              (option.images?.length ?? 0) > 1,
          );
          // Budget left for the room list: everything else in the plan, plus the
          // rest of this part's spend is replaced by the chosen room.
          const roomBudget = plan.budget - spentElsewhere(active);

          return (
            <div
              key={option.id}
              className={cn(
                "overflow-hidden rounded-2xl border bg-white transition-all",
                isSelected
                  ? "border-lagoon shadow-[0_0_0_1px_var(--lagoon),0_14px_30px_-18px_rgb(180_71_31/0.55)]"
                  : disabled
                    ? "border-line opacity-60"
                    : "border-line hover:border-lagoon/40 hover:shadow-[0_14px_30px_-20px_rgb(30_22_17/0.4)]",
                isPending && "border-lagoon",
              )}
            >
              <div className="flex flex-col sm:flex-row">
                {/* Photo */}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAmend(active.key, option.id, action)}
                  aria-label={
                    isExperienceTab
                      ? isSelected
                        ? `Remove ${option.name}`
                        : `Add ${option.name}`
                      : `Choose ${option.name}`
                  }
                  className={cn(
                    "focus-ring group relative block h-44 w-full shrink-0 overflow-hidden text-left sm:h-auto",
                    option.imageFit === "contain"
                      ? "sm:min-h-[150px] sm:w-40"
                      : "sm:min-h-[188px] sm:w-56",
                    disabled ? "cursor-not-allowed" : "cursor-pointer",
                  )}
                >
                  <OptionImage
                    option={option}
                    partKey={active.key}
                    className="h-full w-full sm:absolute sm:inset-0"
                  />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
                  {option.tag && (
                    <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-ink shadow-sm">
                      {option.tag}
                    </span>
                  )}
                  {(isSelected || isPending) && (
                    <span
                      className={cn(
                        "pointer-events-none absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-full text-white shadow-md",
                        isSelected && isExperienceTab ? "bg-ink-800" : "bg-lagoon",
                      )}
                    >
                      {isPending ? (
                        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                      ) : isExperienceTab ? (
                        <X aria-hidden="true" className="size-3.5" />
                      ) : (
                        <Check aria-hidden="true" className="size-3.5" />
                      )}
                    </span>
                  )}
                  {active.key === "stay" && (option.images?.length ?? 0) > 1 && (
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                      {option.images!.length} photos
                    </span>
                  )}
                </button>

                {/* Content */}
                <div className="flex min-w-0 flex-1 flex-col gap-2 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SourceBadge option={option} />
                        {option.category === "car-hire" && (
                          <span className="rounded-full bg-cream px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] text-ink-3 uppercase">
                            Car hire
                          </span>
                        )}
                        {option.category === "transfer" && (
                          <span className="rounded-full bg-cream px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] text-ink-3 uppercase">
                            Transfer
                          </span>
                        )}
                        {hasRooms && (
                          <span className="rounded-full bg-cream px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] text-ink-3 uppercase">
                            {option.rooms!.length} room{option.rooms!.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-[15px] leading-snug font-semibold text-ink">
                        {option.name}
                      </h3>
                      {/* Flight cards show dates/times in the compact itinerary
                          rows below, so the detail line is redundant there. */}
                      {!(active.key === "flight" && hasFlightLegs) && (
                        <p className="mt-0.5 inline-flex flex-wrap items-center gap-1 text-xs leading-snug text-ink-3">
                          {option.detail}
                        </p>
                      )}
                      {active.key === "stay" && (
                        <p className="mt-1 text-[11.5px] font-medium text-ink-2">
                          {Math.max(1, plan.preferences.adults ?? 2)} adult
                          {(plan.preferences.adults ?? 2) === 1 ? "" : "s"}
                          {(plan.preferences.children ?? 0) > 0
                            ? ` · ${plan.preferences.children} child${plan.preferences.children === 1 ? "" : "ren"}`
                            : ""}
                          {` · ${plan.nights} night${plan.nights === 1 ? "" : "s"}`}
                        </p>
                      )}
                      {active.key === "stay" && (option.address || option.location) && (
                        <p className="mt-1 inline-flex items-start gap-1 text-[11.5px] leading-snug text-ink-2">
                          <MapPin aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-lagoon" />
                          <span>{option.address || option.location}</span>
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-price text-xl leading-none font-semibold text-ink tabular-nums">
                        {isExperienceTab && isSelected ? "+" : ""}
                        {money(option.price)}
                      </div>
                      {option.source === "live" &&
                        option.originalPrice !== undefined &&
                        option.currency &&
                        option.currency !== "USD" && (
                          <div className="mt-1 text-[10px] leading-tight text-ink-3">
                            {formatOriginalAmount(option.originalPrice, option.currency)} {option.currency}
                            <br />
                            at demo rate
                          </div>
                        )}
                    </div>
                  </div>

                  {option.description && !hasFlightLegs && (
                    <p className="line-clamp-2 text-[12.5px] leading-relaxed text-ink-3">
                      {option.description}
                    </p>
                  )}

                  {hasFlightLegs && <FlightItinerary legs={flightLegs} compact />}

                  {active.key === "transport" && <TransferItinerary option={option} />}

                  {active.key === "stay" && option.coords && (
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,180px)_1fr] sm:items-start">
                      <StayMap
                        coords={option.coords}
                        label={option.name}
                        address={option.address || option.location}
                        className="h-28 w-full"
                      />
                      {option.images && option.images.length > 1 ? (
                        <PhotoGallery
                          images={option.images}
                          title={option.name}
                          limit={6}
                          className="sm:pt-0.5"
                        />
                      ) : null}
                    </div>
                  )}

                  {(meta.length > 0 || option.features?.length) && (
                    <div className="flex flex-wrap gap-1.5">
                      {/* Flight cards already show the out/return dates in the
                          itinerary rows, so skip the duplicate meta chips. */}
                      {(hasFlightLegs
                        ? meta.filter((item) => !/^(Out|Return|One way)\b/i.test(item))
                        : meta
                      ).map((item, index) => (
                        <span
                          key={`meta-${index}-${item}`}
                          className="rounded-md bg-cream px-2 py-0.5 text-[10.5px] font-medium text-ink-3"
                        >
                          {item}
                        </span>
                      ))}
                      {option.features?.slice(0, 4).map((feature, index) => (
                        <span
                          key={`feature-${index}-${feature}`}
                          className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[10.5px] font-semibold text-ink-800"
                        >
                          <Sparkles aria-hidden="true" className="size-2.5" />
                          {feature}
                        </span>
                      ))}
                    </div>
                  )}

                  {!fits && !isSelected && (
                    <p className="text-[11px] font-semibold text-lagoon-deep">
                      Over budget by {money(totalIfPicked - plan.budget)}
                    </p>
                  )}
                  {onlyExperience && (
                    <p className="text-[11px] font-medium text-ink-3">
                      At least one experience is needed in your plan
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                    {hasDetails || (hasRooms && onSelectRoom) ? (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : option.id)}
                        aria-expanded={isExpanded}
                        className="focus-ring inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-semibold text-ink-3 transition-colors hover:bg-cream hover:text-ink"
                      >
                        {isExpanded
                          ? "Hide details"
                          : "View details"}
                        <ChevronDown
                          aria-hidden="true"
                          className={cn("size-3.5 transition-transform", isExpanded && "rotate-180")}
                        />
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onAmend(active.key, option.id, action)}
                      aria-pressed={isExperienceTab ? isSelected : undefined}
                      className={cn(
                        "focus-ring inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
                        isSelected
                          ? isExperienceTab
                            ? "bg-cream text-ink-2 hover:bg-clay hover:text-lagoon-deep"
                            : "bg-lagoon text-white"
                          : disabled
                            ? "cursor-not-allowed bg-surface-muted text-ink-3"
                            : "bg-ink text-white hover:bg-ink-800",
                      )}
                    >
                      {isPending ? (
                        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                      ) : isExperienceTab ? (
                        isSelected ? (
                          <>
                            <X aria-hidden="true" className="size-3.5" />
                            Remove
                          </>
                        ) : (
                          <>
                            <Plus aria-hidden="true" className="size-3.5" />
                            Add experience
                          </>
                        )
                      ) : isSelected ? (
                        <>
                          <Check aria-hidden="true" className="size-3.5" />
                          Selected
                        </>
                      ) : (
                        "Choose this option"
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {hasRooms && onSelectRoom && (isSelected || isExpanded) && (
                <RoomList
                  option={option}
                  budgetLeftForRooms={roomBudget}
                  busy={busy}
                  onSelectRoom={onSelectRoom}
                />
              )}

              {isSelected && active.key === "stay" && onSelectRoom && hasRooms && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-white px-5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-3">
                    <Check aria-hidden="true" className="size-3 text-lagoon" />
                    Hotel selected · pick your room above
                  </span>
                  <span className="text-[11px] font-semibold text-ink-2 tabular-nums">
                    {roomOf(option)?.name ?? ""} · {money(roomOf(option)?.price ?? option.price)}
                  </span>
                </div>
              )}


              {isExpanded && (
                <OptionDetails
                  option={option}
                  extra={hasFlightLegs ? <FlightItinerary legs={flightLegs} /> : undefined}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Over-budget toggle */}
      {overBudget.length > 0 && (
        <div className="border-t border-line bg-cream/30 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setShowOverBudget((v) => !v)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11.5px] font-semibold text-ink-3 transition-colors hover:bg-white hover:text-ink"
          >
            <ChevronDown
              aria-hidden="true"
              className={cn("size-3.5 transition-transform", showOverBudget && "rotate-180")}
            />
            {showOverBudget
              ? `Hide ${overBudget.length} option${overBudget.length === 1 ? "" : "s"} over budget`
              : `Show ${overBudget.length} option${overBudget.length === 1 ? "" : "s"} over budget`}
          </button>
        </div>
      )}

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-cream/40 px-5 py-3">
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink-3">
          {busy
            ? "Applying your pick — the other steps stay right here"
            : isExperienceTab
              ? `${activeCount} experience${activeCount === 1 ? "" : "s"} in your plan`
              : "All picks are included in your whole-trip total"}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {isLastStep && onBookNow ? (
            <button
              type="button"
              onClick={onBookNow}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-ink-800"
            >
              Book now
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 font-price text-[10px] tabular-nums text-white">
                {money(plan.total)}
              </span>
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          ) : (
            <>
              {nextPart && nextPart.key !== active.key && (
                <button
                  type="button"
                  onClick={() => {
                    onActivePart(nextPart.key);
                    setExpandedId(null);
                    setShowOverBudget(false);
                  }}
                  className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-lagoon/40 hover:text-lagoon-deep"
                >
                  Next: {nextPart.label}
                  <ChevronRight aria-hidden="true" className="size-3.5" />
                </button>
              )}
              {onBookNow && (
                <button
                  type="button"
                  onClick={onBookNow}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-ink-800"
                >
                  Book now
                  <ChevronRight aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
