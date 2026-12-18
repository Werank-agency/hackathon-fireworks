"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { Check, TriangleAlert } from "lucide-react";
import { MAX_BUDGET, MIN_BUDGET } from "@/lib/trip-options";
import { cn } from "@/lib/utils";

const PRESETS = [500, 750, 1000];

export function AnimatedNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = value.toLocaleString("en-US");
      return;
    }
    const from = Number(el.textContent?.replace(/[^\d]/g, "") || 0);
    if (from === value) return;
    const controls = animate(from, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        el.textContent = Math.round(latest).toLocaleString("en-US");
      },
    });
    return () => controls.stop();
  }, [value, reduce]);

  return (
    <span ref={ref} className={className}>
      {value.toLocaleString("en-US")}
    </span>
  );
}

type BudgetPanelProps = {
  budget: number;
  total: number;
  active: boolean;
  onBudgetChange: (value: number) => void;
  partsSpent: number[];
};

export function BudgetPanel({
  budget,
  total,
  active,
  onBudgetChange,
  partsSpent,
}: BudgetPanelProps) {
  const remaining = budget - total;
  const fits = total > 0 && remaining >= 0;
  const spentPct = Math.min((total / Math.max(budget, 1)) * 100, 100);

  return (
    <div className="flex h-full flex-col p-5 sm:p-6">
      <p
        className={cn(
          "font-mono text-[11px] tracking-[0.14em] uppercase transition-colors",
          active ? "text-white" : "text-on-dark-subtle",
        )}
      >
        01 — Budget
      </p>

      <p className="mt-5 text-xs text-on-dark-subtle">Whole trip</p>
      <p className="mt-1 font-price text-4xl font-semibold tracking-tight text-white tabular-nums sm:text-[2.75rem] sm:leading-none">
        <span className="text-on-dark-subtle">$</span>
        <AnimatedNumber value={budget} />
      </p>

      <div className="mt-5">
        <label htmlFor="demo-budget" className="sr-only">
          Trip budget
        </label>
        <input
          id="demo-budget"
          type="range"
          min={MIN_BUDGET}
          max={MAX_BUDGET}
          step={10}
          value={budget}
          onChange={(event) => onBudgetChange(Number(event.target.value))}
          aria-valuetext={`$${budget.toLocaleString("en-US")}`}
          className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
        />
        <div className="mt-2 flex justify-between font-mono text-[10px] text-on-dark-faint tabular-nums">
          <span>${MIN_BUDGET}</span>
          <span>${MAX_BUDGET.toLocaleString("en-US")}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const selected = budget === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onBudgetChange(preset)}
              aria-pressed={selected}
              className={cn(
                "focus-ring rounded-md border px-2 py-1 font-mono text-[10px] font-medium tabular-nums transition-colors",
                selected
                  ? "border-white bg-white text-black"
                  : "border-line-dark text-on-dark-subtle hover:border-white/50 hover:text-white",
              )}
            >
              ${preset.toLocaleString("en-US")}
            </button>
          );
        })}
      </div>

      <div className="mt-auto pt-8">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
            Allocated
          </span>
          <span className="font-mono text-[10px] text-on-dark-subtle tabular-nums">
            ${total.toLocaleString("en-US")} of $
            {budget.toLocaleString("en-US")}
          </span>
        </div>

        {/* hairline meter */}
        <div className="relative mt-2 h-2">
          <div className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
          <div
            className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full bg-white transition-[width] duration-300"
            style={{ width: `${spentPct}%` }}
          />
          {partsSpent.map((price, index) => {
            if (price <= 0) return null;
            const pct = Math.min((price / Math.max(budget, 1)) * 100, 100);
            return (
              <span
                key={index}
                aria-hidden="true"
                className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-white/50"
                style={{ left: `${pct}%` }}
              />
            );
          })}
        </div>

        <p
          className={cn(
            "mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums",
            total === 0
              ? "text-on-dark-subtle"
              : fits
                ? "text-white"
                : "text-white",
          )}
        >
          {total === 0 ? (
            "Nothing allocated yet"
          ) : fits ? (
            <>
              <Check aria-hidden="true" className="size-3" />$
              {remaining.toLocaleString("en-US")} left
            </>
          ) : (
            <>
              <TriangleAlert aria-hidden="true" className="size-3" />$
              {Math.abs(remaining).toLocaleString("en-US")} over budget
            </>
          )}
        </p>
      </div>
    </div>
  );
}
