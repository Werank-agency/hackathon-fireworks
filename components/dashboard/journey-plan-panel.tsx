"use client";

import { useState } from "react";
import {
  BedDouble,
  CarTaxiFront,
  Check,
  ChevronDown,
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
import { cn } from "@/lib/utils";

const PART_ICONS: Record<JourneyPartKey, typeof Plane> = {
  flight: Plane,
  transport: CarTaxiFront,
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
}: {
  plan: JourneyPlan | null;
  onAmend: (part: JourneyPartKey, optionId: string, action?: "select" | "add" | "remove") => void;
  onBookNow?: () => void;
  busy: boolean;
}) {
  const [openPart, setOpenPart] = useState<JourneyPartKey | null>(null);

  if (!plan) {
    return (
      <aside className="hidden w-[22rem] shrink-0 flex-col border-l border-ink/[0.07] bg-cream/60 p-6 xl:flex">
        <PlanEmpty />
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
    <aside className="hidden w-[22rem] shrink-0 flex-col overflow-y-auto border-l border-ink/[0.07] bg-cream/60 p-6 xl:flex">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-terracotta-deep uppercase">
          Your journey
        </p>
        <span className="inline-flex items-center gap-1 rounded-full bg-sage-mist px-2 py-0.5 text-[10px] font-semibold text-sage-deep">
          <Sparkles aria-hidden="true" className="size-3" />
          AI planned
        </span>
      </div>

      <div className="mt-4">
        <p className="inline-flex items-center gap-1.5 text-xs text-ink/55">
          <MapPin aria-hidden="true" className="size-3.5 text-terracotta" />
          {plan.origin} → {plan.city}, {plan.country} · {plan.nights} nights
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">
          {plan.city}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">{plan.summary}</p>
      </div>

      <div className="card-shadow mt-5 rounded-2xl border border-ink/[0.08] bg-white p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink/45 uppercase">
              Whole trip
            </p>
            <p className="display-tight mt-1 font-display text-4xl font-semibold text-ink tabular-nums">
              {money(plan.total)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink/45 uppercase">
              Budget
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-ink/70 tabular-nums">
              {money(plan.budget)}
            </p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500",
              left >= 0 ? "bg-sage" : "bg-terracotta",
            )}
            style={{ width: `${spentPct}%` }}
          />
        </div>
        <p
          className={cn(
            "mt-2 inline-flex items-center gap-1.5 text-xs font-medium",
            left >= 0 ? "text-sage-deep" : "text-terracotta-deep",
          )}
        >
          <Check aria-hidden="true" className="size-3.5" />
          {left >= 0
            ? `${money(left)} left under budget`
            : `${money(Math.abs(left))} over budget`}
        </p>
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
          return (
            <div
              key={part.key}
              className="overflow-hidden rounded-xl border border-ink/[0.08] bg-white"
            >
              <button
                type="button"
                onClick={() => setOpenPart((cur) => (cur === part.key ? null : part.key))}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-clay text-terracotta-deep">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-semibold tracking-[0.12em] text-ink/45 uppercase">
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
                  <span className="font-display text-sm font-semibold text-ink tabular-nums">
                    {money(spentOnPart(plan, part.key))}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-3.5 text-ink/35 transition-transform",
                      isOpen && "rotate-180",
                    )}
                  />
                </span>
              </button>

              {isOpen && (
                <div className="space-y-1 border-t border-ink/[0.07] bg-cream/50 p-2">
                  {isExp && (
                    <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-medium text-ink/45">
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
                              ? "cursor-not-allowed text-ink/35"
                              : "text-ink/75 hover:bg-white",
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
                                      ? "bg-white/15 text-white/85"
                                      : "bg-clay text-terracotta-deep",
                                  )}
                                >
                                  {feature}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums">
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
            className="focus-ring card-shadow flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-terracotta text-sm font-semibold text-white transition-colors hover:bg-terracotta-deep"
          >
            Book now
            <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px] tabular-nums">
              {money(plan.total)}
            </span>
          </button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-ink/40">
            See every provider and booking detail before you confirm.
          </p>
        </div>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-ink/45">
        Ask in the chat to change your budget, nights or picks — the plan updates
        live. Prices are illustrative while live inventory is connected.
      </p>
    </aside>
  );
}

export function PlanEmpty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-clay text-terracotta-deep">
        <Sparkles aria-hidden="true" className="size-5" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold text-ink">
        Your plan appears here
      </h2>
      <p className="mt-2 max-w-[15rem] text-sm leading-relaxed text-ink/55">
        Tell the planner where you want to go and your budget — flights, stay,
        taxi and experiences will be laid out with one clear total.
      </p>
    </div>
  );
}
