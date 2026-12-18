"use client";

import { useEffect, useMemo } from "react";
import {
  BedDouble,
  Bus,
  CalendarDays,
  Check,
  Lock,
  MapPin,
  Plane,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import type {
  JourneyPart,
  JourneyPartKey,
  JourneyOption,
  JourneyPlan,
} from "@/lib/journey-types";
import { experienceIdsOf } from "@/lib/journey-engine";
import { providerById, type Provider } from "@/lib/providers";
import { ProviderMark } from "@/components/dashboard/provider-mark";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const PART_META: Record<
  JourneyPartKey,
  { label: string; icon: typeof Plane }
> = {
  flight: { label: "Flight", icon: Plane },
  transport: { label: "Transportation", icon: Bus },
  stay: { label: "Stay", icon: BedDouble },
  experience: { label: "Experiences", icon: Ticket },
};

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

/** The option(s) currently selected for a part. */
export function chosenOptions(plan: JourneyPlan, part: JourneyPart): JourneyOption[] {
  if (part.key === "experience") {
    return experienceIdsOf(plan.selections)
      .map((id) => part.options.find((o) => o.id === id))
      .filter((o): o is JourneyOption => Boolean(o));
  }
  const option = part.options.find((o) => o.id === plan.selections[part.key]);
  return option ? [option] : [];
}

/** Providers that will fulfil the booking for a part (illustrative). */
function providersForChosen(part: JourneyPart, options: JourneyOption[]): Provider[] {
  const ids = new Set<string>();
  for (const option of options) {
    if (option.provider) ids.add(option.provider);
  }
  if (ids.size === 0) {
    const first = part.options.find((o) => o.provider)?.provider;
    if (first) ids.add(first);
  }
  return [...ids]
    .map((id) => providerById(id))
    .filter((p): p is Provider => Boolean(p));
}

export function BookingModal({
  plan,
  onClose,
}: {
  plan: JourneyPlan;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups = useMemo(
    () =>
      plan.parts.map((part) => {
        const options = chosenOptions(plan, part);
        const providers = providersForChosen(part, options);
        const subtotal = options.reduce((sum, o) => sum + o.price, 0);
        return { part, options, providers, subtotal };
      }),
    [plan],
  );

  const left = plan.budget - plan.total;
  const itemCount = groups.reduce((sum, g) => sum + g.options.length, 0);
  const providerCount = new Set(
    groups.flatMap((g) => g.providers.map((p) => p.id)),
  ).size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-in flex max-h-[94svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white text-ink shadow-[0_30px_80px_-30px_rgb(30_22_17/0.45)] sm:max-h-[90svh] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
              <Sparkles aria-hidden="true" className="size-3" />
              Review &amp; book
            </p>
            <h2
              id="booking-title"
              className="mt-1 truncate font-display text-2xl font-semibold tracking-tight sm:text-[1.65rem]"
            >
              {plan.origin} → {plan.city}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-3.5 text-lagoon" />
                {plan.city}, {plan.country}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" className="size-3.5 text-lagoon" />
                {plan.nights} nights
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-cream hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {/* Summary strip — 3 clean numbers */}
        <div className="grid grid-cols-3 divide-x divide-line border-b border-line bg-cream/50">
          <div className="px-5 py-3 sm:px-7">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Whole trip
            </p>
            <p className="mt-0.5 font-price text-2xl font-semibold text-ink tabular-nums">
              {money(plan.total)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              Budget
            </p>
            <p className="mt-0.5 font-price text-2xl font-semibold text-ink-3 tabular-nums">
              {money(plan.budget)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              {left >= 0 ? "Left over" : "Over"}
            </p>
            <p
              className={cn(
                "mt-0.5 font-price text-2xl font-semibold tabular-nums",
                left >= 0 ? "text-ink-800" : "text-lagoon-deep",
              )}
            >
              {money(Math.abs(left))}
            </p>
          </div>
        </div>

        {/* Body — one tidy card per booking item */}
        <ScrollArea
          className="min-h-0 flex-1"
          viewportClassName="px-5 py-4 sm:px-7 sm:py-5"
        >
          <div className="space-y-2.5">
            {groups.map(({ part, options, providers }) => {
              const meta = PART_META[part.key];
              const Icon = meta.icon;
              const multiple = options.length > 1;
              return (
                <section
                  key={part.key}
                  className="overflow-hidden rounded-2xl border border-line"
                >
                  {/* Section header */}
                  <div className="flex items-center justify-between gap-3 bg-cream/60 px-4 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                      <span className="grid size-5 place-items-center rounded-md bg-clay text-lagoon-deep">
                        <Icon aria-hidden="true" className="size-3" />
                      </span>
                      {meta.label}
                      {multiple && (
                        <span className="rounded-full bg-line px-1.5 py-0.5 font-mono text-[9px] text-ink-3 normal-case">
                          {options.length} selected
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-price text-xs font-semibold text-ink-2 tabular-nums">
                      {money(options.reduce((sum, o) => sum + o.price, 0))}
                    </span>
                  </div>

                  <div className="divide-y divide-line bg-white">
                    {options.map((option) => {
                      const provider = option.provider
                        ? providerById(option.provider)
                        : null;
                      return (
                        <div
                          key={option.id}
                          className="flex items-start justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold leading-snug text-ink">
                              {option.name}
                            </p>
                            <p className="mt-0.5 text-xs leading-snug text-ink-3">
                              {option.detail}
                            </p>
                            {(option.meta?.length || option.features?.length) && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {(option.meta ?? []).slice(0, 4).map((item) => (
                                  <span
                                    key={item}
                                    className="rounded-md bg-cream px-1.5 py-0.5 text-[10px] font-medium text-ink-3"
                                  >
                                    {item}
                                  </span>
                                ))}
                                {(option.features ?? []).slice(0, 3).map((f) => (
                                  <span
                                    key={f}
                                    className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-800"
                                  >
                                    {f}
                                  </span>
                                ))}
                              </div>
                            )}
                            {option.location && (
                              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-ink-3">
                                <MapPin
                                  aria-hidden="true"
                                  className="size-3 shrink-0 text-lagoon"
                                />
                                <span className="truncate">{option.location}</span>
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span className="font-price text-sm font-semibold text-ink tabular-nums">
                              {money(option.price)}
                            </span>
                            {provider && (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2 py-1">
                                <ProviderMark provider={provider} size="xs" />
                                <span className="text-[10px] font-semibold text-ink-2">
                                  {provider.name}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {providers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-line bg-cream/40 px-4 py-2">
                      <span className="text-[10px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
                        Booked through
                      </span>
                      {providers.map((provider) => (
                        <span
                          key={provider.id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 shadow-[0_1px_2px_rgb(30_22_17/0.05)]"
                        >
                          <ProviderMark provider={provider} size="xs" />
                          <span className="text-[10px] font-semibold text-ink-2">
                            {provider.name}
                          </span>
                          <Check aria-hidden="true" className="size-2.5 text-ink-700" />
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </ScrollArea>

        {/* Footer — single clear CTA */}
        <div className="border-t border-line bg-cream/60 px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-xs text-ink-3">
              <span className="font-semibold text-ink">{itemCount} items</span>{" "}
              across{" "}
              <span className="font-semibold text-ink">
                {providerCount} providers
              </span>
            </p>
            <p
              className={cn(
                "inline-flex items-center gap-1 text-xs font-medium",
                left >= 0 ? "text-ink-800" : "text-lagoon-deep",
              )}
            >
              <Check aria-hidden="true" className="size-3.5" />
              {left >= 0
                ? `${money(left)} left under your ${money(plan.budget)} budget`
                : `${money(Math.abs(left))} over your ${money(plan.budget)} budget`}
            </p>
          </div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Live booking will be enabled once provider APIs are connected"
            className="mt-3 flex h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-line bg-surface-muted text-sm font-semibold text-ink-3"
          >
            <Lock aria-hidden="true" className="size-4" />
            Coming soon — once we connect to their live APIs
          </button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-3">
            Stays, transportation and experiences are live Hotelbeds availability
            from the test environment (prices converted to USD at demo rates);
            flights come from live Duffel availability (test mode). Booking
            confirmation is not enabled yet.
          </p>
        </div>
      </div>
    </div>
  );
}
