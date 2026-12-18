"use client";

import { useState } from "react";
import {
  BedDouble,
  Bus,
  Check,
  ChevronDown,
  LoaderCircle,
  MapPin,
  Plane,
  Sparkles,
  Ticket,
} from "lucide-react";
import type {
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
} from "@/lib/journey-types";
import { experienceIdsOf } from "@/lib/journey-engine";
import { formatDateRange } from "@/lib/dates";
import { RollingNumber } from "@/components/dashboard/rolling-number";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const PART_ICONS: Record<JourneyPartKey, typeof Plane> = {
  flight: Plane,
  transport: Bus,
  stay: BedDouble,
  experience: Ticket,
};

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

function spentOnPart(plan: JourneyPlan, key: JourneyPartKey) {
  const part = plan.parts.find((p) => p.key === key);
  if (!part) return 0;
  if (key === "experience") {
    return experienceIdsOf(plan.selections).reduce(
      (sum, id) => sum + (part.options.find((o) => o.id === id)?.price ?? 0),
      0,
    );
  }
  return part.options.find((o) => o.id === plan.selections[key])?.price ?? 0;
}

export function JourneyPlanPanel({
  plan,
  onAmend,
  onBookNow,
  busy,
  updatingPart = null,
  statusText = null,
}: {
  plan: JourneyPlan | null;
  onAmend: (part: JourneyPartKey, optionId: string, action?: "select" | "add" | "remove") => void;
  onBookNow?: () => void;
  busy: boolean;
  /** Part currently being recalculated (highlighted with a spinner). */
  updatingPart?: JourneyPartKey | null;
  /** Human-readable current step, e.g. "Checking live Hotelbeds availability". */
  statusText?: string | null;
}) {
  const [openPart, setOpenPart] = useState<JourneyPartKey | null>(null);

  if (!plan) {
    return (
      <aside className="hidden w-[22rem] shrink-0 flex-col border-l border-line bg-cream/60 p-6 xl:flex">
        {busy ? <PlanLoading statusText={statusText} /> : <PlanEmpty />}
      </aside>
    );
  }

  const left = plan.budget - plan.total;
  const spentPct = Math.min(100, Math.round((plan.total / Math.max(1, plan.budget)) * 100));
  const selectedExperienceIds = experienceIdsOf(plan.selections);

  const spentElsewhere = (part: JourneyPart) =>
    plan.parts.reduce((sum, other) => {
      if (other.key === part.key) return sum;
      return sum + spentOnPart(plan, other.key);
    }, 0);

  return (
    <ScrollArea
      render={<aside />}
      className="hidden w-[22rem] shrink-0 border-l border-line bg-cream/60 xl:flex"
      viewportClassName="px-6 py-6"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
          Your journey
        </p>
        {busy ? (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full bg-clay px-2 py-0.5 text-[10px] font-semibold text-lagoon-deep"
          >
            <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />
            Updating…
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-800">
            <Sparkles aria-hidden="true" className="size-3" />
            AI planned
          </span>
        )}
      </div>

      {busy && statusText && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-lagoon/20 bg-white/80 px-3 py-2">
          <span className="relative flex size-2 shrink-0">
            <span className="plan-pulse absolute inline-flex size-full rounded-full bg-lagoon" />
            <span className="relative inline-flex size-2 rounded-full bg-lagoon" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-2">
            {statusText}
          </span>
        </div>
      )}

      <div className="mt-4">
        <p className="inline-flex items-center gap-1.5 text-xs text-ink-3">
          <MapPin aria-hidden="true" className="size-3.5 text-lagoon" />
          {plan.origin} → {plan.city}, {plan.country} · {plan.nights} nights
        </p>
        {plan.checkIn && plan.checkOut && (
          <p className="mt-1 text-[11px] font-medium text-ink-3">
            {formatDateRange(plan.checkIn, plan.checkOut)}
          </p>
        )}
        <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">
          {plan.city}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-3">{plan.summary}</p>
      </div>

      <div
        className={cn(
          "card-shadow mt-5 rounded-2xl border bg-white p-4 transition-colors",
          busy ? "border-lagoon/30" : "border-line",
        )}
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Whole trip
            </p>
            <p
              className={cn(
                "display-tight mt-1 font-price text-4xl font-semibold text-ink transition-opacity duration-300",
                busy && "opacity-70",
              )}
            >
              <RollingNumber value={plan.total} />
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Budget
            </p>
            <p className="mt-1 font-price text-lg font-semibold text-ink-2 tabular-nums">
              {money(plan.budget)}
            </p>
          </div>
        </div>
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          {busy ? (
            <div className="plan-progress-sweep h-full w-1/3 rounded-full bg-lagoon" />
          ) : (
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500",
                left >= 0 ? "bg-ink-800" : "bg-lagoon",
              )}
              style={{ width: `${spentPct}%` }}
            />
          )}
        </div>
        {busy ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-lagoon-deep">
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
            Recalculating your trip…
          </p>
        ) : (
          <p
            className={cn(
              "mt-2 inline-flex items-center gap-1.5 text-xs font-medium",
              left >= 0 ? "text-ink-800" : "text-lagoon-deep",
            )}
          >
            <Check aria-hidden="true" className="size-3.5" />
            {left >= 0
              ? `${money(left)} left under budget`
              : `${money(Math.abs(left))} over budget`}
          </p>
        )}
      </div>

      <div className="mt-4 space-y-1.5">
        {plan.parts.map((part) => {
          const Icon = PART_ICONS[part.key];
          const isExp = part.key === "experience";
          const selected = part.options.find(
            (o) => o.id === plan.selections[part.key],
          );
          const expNames = isExp
            ? selectedExperienceIds
                .map((id) => part.options.find((o) => o.id === id)?.name)
                .filter((n): n is string => Boolean(n))
            : [];
          const label = isExp
            ? expNames.length > 1
              ? `${expNames[0]} +${expNames.length - 1} more`
              : (expNames[0] ?? selected?.name ?? "Choose an option")
            : (selected?.name ?? "Choose an option");
          const isOpen = openPart === part.key;
          const elsewhere = spentElsewhere(part);
          const isUpdating = busy && updatingPart === part.key;
          const isBusyAll = busy && updatingPart === null;
          const showBusy = isUpdating || isBusyAll;
          return (
            <div
              key={part.key}
              className={cn(
                "overflow-hidden rounded-xl border bg-white transition-colors",
                isUpdating ? "border-lagoon/40" : "border-line",
              )}
            >
              <button
                type="button"
                onClick={() => setOpenPart((cur) => (cur === part.key ? null : part.key))}
                aria-expanded={isOpen}
                disabled={busy}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left",
                  busy && "cursor-default",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "relative grid size-8 shrink-0 place-items-center rounded-lg bg-clay text-lagoon-deep transition-opacity",
                      isUpdating && "bg-lagoon/15",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn("size-4", showBusy && "opacity-30")}
                    />
                    {isUpdating && (
                      <LoaderCircle
                        aria-hidden="true"
                        className="absolute size-5 animate-spin text-lagoon"
                      />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
                      {part.label}
                      {isExp && selectedExperienceIds.length > 1
                        ? ` · ${selectedExperienceIds.length}`
                        : ""}
                    </span>
                    <span className="block truncate text-sm font-medium text-ink">
                      {label}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {isUpdating ? (
                    <span
                      aria-hidden="true"
                      className="plan-shimmer h-4 w-12 rounded-md bg-line"
                    />
                  ) : (
                    <span className="font-price text-sm font-semibold text-ink tabular-nums">
                      {money(spentOnPart(plan, part.key))}
                    </span>
                  )}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-3.5 text-ink-4 transition-transform",
                      isOpen && "rotate-180",
                      showBusy && "opacity-30",
                    )}
                  />
                </span>
              </button>

              {isOpen && (
                <div className="space-y-1 border-t border-line bg-cream/50 p-2">
                  {isExp && (
                    <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-medium text-ink-3">
                      Tap to add or remove — several experiences are fine if
                      they fit your budget.
                    </p>
                  )}
                  {part.options.map((option) => {
                    const isSelected = isExp
                      ? selectedExperienceIds.includes(option.id)
                      : plan.selections[part.key] === option.id;
                    const ownSpend = isExp
                      ? selectedExperienceIds
                          .filter((id) => id !== option.id)
                          .reduce(
                            (sum, id) =>
                              sum +
                              (part.options.find((o) => o.id === id)?.price ?? 0),
                            0,
                          )
                      : spentOnPart(plan, part.key);
                    const fits = elsewhere + ownSpend + option.price <= plan.budget;
                    const onlyExperience =
                      isExp && isSelected && selectedExperienceIds.length <= 1;
                    const disabled = busy || (!fits && !isSelected) || onlyExperience;
                    const action = isExp
                      ? isSelected
                        ? "remove"
                        : "add"
                      : "select";
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => onAmend(part.key, option.id, action)}
                        className={cn(
                          "focus-ring flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                          isSelected
                            ? "bg-ink text-white"
                            : disabled
                              ? "cursor-not-allowed text-ink-4"
                              : "text-ink-2 hover:bg-white",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">
                            {isExp && isSelected ? "✓ " : ""}
                            {option.name}
                          </span>
                          <span className="block truncate text-[11px] opacity-65">
                            {option.detail}
                            {!fits && !isSelected ? " · over budget" : ""}
                          </span>
                          {option.features?.length ? (
                            <span className="mt-1 flex flex-wrap gap-1">
                              {option.features.slice(0, 3).map((feature) => (
                                <span
                                  key={feature}
                                  className={cn(
                                    "rounded-full px-1.5 py-0.5 text-[9px] font-semibold tracking-wide uppercase",
                                    isSelected
                                      ? "bg-white/15 text-on-dark-muted"
                                      : "bg-clay text-lagoon-deep",
                                  )}
                                >
                                  {feature}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 font-price text-xs tabular-nums">
                          {money(option.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {onBookNow && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onBookNow}
            className="focus-ring card-shadow flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-lagoon text-sm font-semibold text-white transition-colors hover:bg-lagoon-deep"
          >
            Book now
            <span className="rounded-full bg-white/20 px-2 py-0.5 font-price text-[11px] tabular-nums text-white">
              {money(plan.total)}
            </span>
          </button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-3">
            See every provider and booking detail before you confirm.
          </p>
        </div>
      )}

      {plan.live && (
        <p className="mt-4 text-[11px] leading-relaxed text-ink-3">
          {[
            plan.live.flights ? "flights" : "",
            plan.live.stays ? "stays" : "",
            plan.live.transportation || plan.live.carHire ? "transportation" : "",
            plan.live.experiences ? "experiences" : "",
          ]
            .filter(Boolean)
            .join(", ") || "No parts"}
          {plan.live.flights || plan.live.stays || plan.live.transportation || plan.live.carHire || plan.live.experiences
            ? " are live availability (Duffel flights · Hotelbeds stays, transportation and experiences, test environment), converted to USD at demo rates. "
            : " are illustrative. "}
          Anything else is illustrative. Ask in the chat to change your budget,
          dates or picks — the plan updates live.
        </p>
      )}
      {!plan.live && (
        <p className="mt-4 text-[11px] leading-relaxed text-ink-3">
          Ask in the chat to change your budget, nights or picks — the plan
          updates live. Prices are illustrative while live inventory is connected.
        </p>
      )}
    </ScrollArea>
  );
}

export function PlanEmpty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-clay text-lagoon-deep">
        <Sparkles aria-hidden="true" className="size-5" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold text-ink">
        Your plan appears here
      </h2>
      <p className="mt-2 max-w-[15rem] text-sm leading-relaxed text-ink-3">
        Tell the planner where you want to go and your budget — flights, stay,
        transportation and experiences will be laid out with one clear total.
      </p>
    </div>
  );
}

/** Right-column loading state shown while the agent builds the very first plan. */
export function PlanLoading({ statusText }: { statusText?: string | null }) {
  return (
    <div className="flex flex-1 flex-col" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
          Your journey
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-clay px-2 py-0.5 text-[10px] font-semibold text-lagoon-deep">
          <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />
          Planning…
        </span>
      </div>

      <div className="mt-4 space-y-2">
        <div className="plan-shimmer h-3.5 w-40 rounded-md bg-line" />
        <div className="plan-shimmer h-3.5 w-24 rounded-md bg-line" />
        <div className="plan-shimmer h-8 w-28 rounded-lg bg-line" />
      </div>

      {statusText && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-lagoon/20 bg-white/80 px-3 py-2">
          <span className="relative flex size-2 shrink-0">
            <span className="plan-pulse absolute inline-flex size-full rounded-full bg-lagoon" />
            <span className="relative inline-flex size-2 rounded-full bg-lagoon" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-2">
            {statusText}
          </span>
        </div>
      )}

      <div className="card-shadow mt-5 rounded-2xl border border-lagoon/30 bg-white p-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Whole trip
            </p>
            <div className="plan-shimmer h-9 w-28 rounded-lg bg-line" />
          </div>
          <div className="space-y-2 text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Budget
            </p>
            <div className="plan-shimmer h-5 w-14 rounded-md bg-line" />
          </div>
        </div>
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="plan-progress-sweep h-full w-1/3 rounded-full bg-lagoon" />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-3"
          >
            <div className="plan-pulse size-8 shrink-0 rounded-lg bg-clay" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="plan-shimmer h-2.5 w-16 rounded bg-line" />
              <div className="plan-shimmer h-3.5 w-3/4 rounded bg-line" />
            </div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-center text-[11px] text-ink-3">
        Checking live flights, stays, transportation and experiences against your budget…
      </p>
    </div>
  );
}
