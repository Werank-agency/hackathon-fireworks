"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, LoaderCircle } from "lucide-react";
import type { LogEntry, PlannerPhase } from "@/lib/trip-script";
import { cn } from "@/lib/utils";

type PlanningLogProps = {
  phase: PlannerPhase;
  entries: LogEntry[];
  budget: number;
  total: number;
  remaining: number;
  reduce: boolean;
};

export function PlanningLog({
  phase,
  entries,
  budget,
  total,
  remaining,
  reduce,
}: PlanningLogProps) {
  const status =
    phase === "idle"
      ? "Waiting for a budget"
      : phase === "budget"
        ? "Reading your budget…"
        : phase === "searching"
          ? "Searching the market…"
          : phase === "choosing"
            ? "Best options found"
            : "Trip planned";

  const statusMeta =
    phase === "choosing"
      ? "4.2s"
      : phase === "done"
        ? `${total > 0 && remaining >= 0 ? "Fits" : "Over"} budget`
        : "";

  return (
    <div className="flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <p
          className={cn(
            "font-mono text-[11px] tracking-[0.14em] uppercase transition-colors",
            phase === "searching" || phase === "choosing"
              ? "text-white"
              : "text-on-dark-subtle",
          )}
        >
          02 — AI planning
        </p>
        {statusMeta && (
          <span className="font-mono text-[10px] text-on-dark-subtle tabular-nums">
            {statusMeta}
          </span>
        )}
      </div>

      <p
        className="mt-4 flex items-center gap-2 text-sm font-medium text-on-dark-muted"
        role="status"
        aria-live="polite"
      >
        {phase === "searching" || phase === "budget" ? (
          <LoaderCircle
            aria-hidden="true"
            className={cn("size-3.5 text-on-dark-muted", !reduce && "animate-spin")}
          />
        ) : phase === "done" || phase === "choosing" ? (
          <Check aria-hidden="true" className="size-3.5 text-white" />
        ) : (
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-white/35"
          />
        )}
        {status}
      </p>

      <div
        role="log"
        aria-live="polite"
        aria-label="Planning activity"
        className="mt-2 flex-1 overflow-hidden"
      >
        <AnimatePresence initial={false}>
          {entries.map((entry) => (
            <motion.div
              key={entry.id}
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex items-start gap-2.5 border-b border-line-dark py-[7px] last:border-0"
            >
              <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
                {entry.status === "active" ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className={cn(
                      "size-3 text-on-dark-muted",
                      !reduce && "animate-spin",
                    )}
                  />
                ) : entry.kind === "pick" ? (
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-white"
                  />
                ) : (
                  <Check aria-hidden="true" className="size-3 text-on-dark-subtle" />
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-xs font-medium",
                    entry.status === "active" ? "text-white" : "text-on-dark-muted",
                  )}
                >
                  {entry.label}
                </span>
                <AnimatePresence initial={false}>
                  {entry.detail && entry.status === "active" && (
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="block text-[11px] leading-snug text-on-dark-subtle"
                    >
                      {entry.detail}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>

              {entry.meta && (
                <span className="mt-0.5 shrink-0 font-mono text-[10px] text-on-dark-faint tabular-nums">
                  {entry.meta}
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {entries.length === 0 && (
          <p className="py-2 text-xs text-on-dark-faint">
            The plan and its thinking will appear here.
          </p>
        )}
      </div>

      <div className="mt-3 border-t border-dashed border-line-dark pt-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
            Working total
          </span>
          <span className="font-price text-xl font-semibold text-white tabular-nums">
            <span className="text-on-dark-subtle">$</span>
            {total.toLocaleString("en-US")}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-on-dark-subtle tabular-nums">
          {total === 0
            ? `Budget $${budget.toLocaleString("en-US")} · 5 nights in Lisbon`
            : `Budget $${budget.toLocaleString("en-US")} · $${Math.abs(remaining).toLocaleString("en-US")} ${remaining >= 0 ? "left" : "over"}`}
        </p>
      </div>
    </div>
  );
}
