"use client";

import { useMemo, useState } from "react";
import { Check, Plane, RotateCcw } from "lucide-react";
import {
  DEFAULT_BUDGET,
  MAX_BUDGET,
  MIN_BUDGET,
  buildTripOptions,
  type PartKey,
} from "@/lib/trip-options";
import { cn } from "@/lib/utils";

const PRESETS = [500, 750, 1000];
const DEFAULT_SELECTIONS: Record<PartKey, string> = {
  flight: "flex",
  transport: "taxis",
  stay: "studio",
  experiences: "food",
};

export function Planner() {
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [selections, setSelections] =
    useState<Record<PartKey, string>>(DEFAULT_SELECTIONS);
  const [openPart, setOpenPart] = useState<PartKey | null>(null);
  const parts = useMemo(() => buildTripOptions(budget), [budget]);

  const total = parts.reduce((sum, part) => {
    const id = selections[part.key];
    return sum + (part.options.find((option) => option.id === id)?.price ?? 0);
  }, 0);
  const remaining = budget - total;

  const choose = (partKey: PartKey, optionId: string, price: number) => {
    const currentTotal = parts.reduce((sum, part) => {
      const id = part.key === partKey ? undefined : selections[part.key];
      return sum + (part.options.find((option) => option.id === id)?.price ?? 0);
    }, 0);
    if (currentTotal + price > budget) return;
    setSelections((prev) => ({ ...prev, [partKey]: optionId }));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-line-dark bg-ink-950 text-left text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-dark px-5 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold tracking-[-0.02em]">
            <svg viewBox="0 0 32 32" aria-hidden="true" className="size-5 shrink-0 text-on-dark">
              <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
              <path d="M8.5 21.5c2.4 0 3.4-2.6 4.2-5 1-3 2.3-5.5 5.3-5.5 1.6 0 2.6.8 3.4 1.9" fill="none" stroke="var(--lagoon-300)" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="9" cy="21.5" r="2" fill="var(--lagoon-300)" />
              <path d="M18.4 20.8l2.3 2.3 4.4-4.9" fill="none" stroke="#0b161c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            doablely<span className="text-lagoon-300">.</span>
          </span>
          <span className="h-3 w-px bg-white/15" aria-hidden="true" />
          <span className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
            London → Lisbon · 5 nights
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setBudget(DEFAULT_BUDGET);
            setSelections(DEFAULT_SELECTIONS);
            setOpenPart(null);
          }}
          className="focus-ring inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[10px] tracking-[0.1em] text-on-dark-subtle uppercase transition-colors hover:text-white"
        >
          <RotateCcw aria-hidden="true" className="size-3" />
          Reset
        </button>
      </div>

      <div className="grid divide-y divide-line-dark lg:grid-cols-[0.85fr_1.15fr] lg:divide-x lg:divide-y-0">
        <div className="flex flex-col p-5 sm:p-6">
          <p className="font-mono text-[11px] tracking-[0.14em] text-on-dark-subtle uppercase">
            01 — Budget
          </p>
          <p className="mt-4 text-xs text-on-dark-subtle">Whole trip</p>
          <p className="mt-1 font-price text-4xl font-semibold tracking-tight tabular-nums">
            <span className="text-on-dark-subtle">$</span>
            {budget.toLocaleString("en-US")}
          </p>

          <label htmlFor="planner-budget" className="sr-only">
            Trip budget
          </label>
          <input
            id="planner-budget"
            type="range"
            min={MIN_BUDGET}
            max={MAX_BUDGET}
            step={10}
            value={budget}
            onChange={(event) => setBudget(Number(event.target.value))}
            aria-valuetext={`$${budget.toLocaleString("en-US")}`}
            className="mt-6 h-1 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
          />
          <div className="mt-2 flex justify-between font-mono text-[10px] text-on-dark-faint tabular-nums">
            <span>${MIN_BUDGET}</span>
            <span>${MAX_BUDGET.toLocaleString("en-US")}</span>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setBudget(preset)}
                aria-pressed={budget === preset}
                className={cn(
                  "focus-ring rounded-md border px-2.5 py-1 font-mono text-[10px] tabular-nums transition-colors",
                  budget === preset
                    ? "border-white bg-white text-black"
                    : "border-line-dark text-on-dark-subtle hover:border-white/50 hover:text-white",
                )}
              >
                ${preset.toLocaleString("en-US")}
              </button>
            ))}
          </div>

          <div className="mt-8 border-t border-dashed border-line-dark pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
                Whole trip
              </span>
              <span className="font-price text-2xl font-semibold tabular-nums">
                ${total.toLocaleString("en-US")}
              </span>
            </div>
            <p
              className={cn(
                "mt-2 inline-flex items-center gap-1.5 text-[11px]",
                remaining >= 0 ? "text-on-dark-muted" : "text-lagoon-bright",
              )}
            >
              <Check aria-hidden="true" className="size-3" />
              {remaining >= 0
                ? `Fits your budget · $${remaining.toLocaleString("en-US")} left`
                : `$${Math.abs(remaining).toLocaleString("en-US")} over budget`}
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="font-mono text-[11px] tracking-[0.14em] text-on-dark-subtle uppercase">
            02 — Choose what fits
          </p>
          <div className="mt-4 space-y-1.5">
            {parts.map((part) => {
              const isOpen = openPart === part.key;
              const selected = part.options.find(
                (option) => option.id === selections[part.key],
              );
              const spentElsewhere = parts.reduce((sum, other) => {
                if (other.key === part.key) return sum;
                const id = selections[other.key];
                return (
                  sum +
                  (other.options.find((option) => option.id === id)?.price ?? 0)
                );
              }, 0);

              return (
                <div
                  key={part.key}
                  className="rounded-lg border border-line-dark bg-white/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPart((current) =>
                        current === part.key ? null : part.key,
                      )
                    }
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
                  >
                    <span>
                      <span className="block font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
                        {part.label}
                      </span>
                      <span className="mt-0.5 block text-sm font-medium">
                        {selected?.name ?? "Choose an option"}
                      </span>
                    </span>
                    <span className="shrink-0 font-price text-sm font-semibold tabular-nums">
                      ${selected?.price ?? 0}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="space-y-1 border-t border-line-dark px-2.5 py-2">
                      {part.options.map((option) => {
                        const fits =
                          spentElsewhere + option.price <= budget;
                        const isSelected = selections[part.key] === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            disabled={!fits && !isSelected}
                            onClick={() => choose(part.key, option.id, option.price)}
                            className={cn(
                              "focus-ring flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-white text-black"
                                : fits
                                  ? "text-on-dark-muted hover:bg-white/[0.06]"
                                  : "cursor-not-allowed text-on-dark-faint",
                            )}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-medium">
                                {option.name}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] opacity-60">
                                {option.detail}
                              </span>
                            </span>
                            <span className="shrink-0 font-price text-xs tabular-nums">
                              ${option.price}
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

          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-on-dark-subtle">
            <Plane aria-hidden="true" className="size-3.5" />
            Prices are illustrative while live market data is connected.
          </p>
        </div>
      </div>
    </section>
  );
}
