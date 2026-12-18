"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";
import { Lightbulb, RotateCcw } from "lucide-react";
import { BudgetPanel } from "@/components/landing/budget-panel";
import { ChoicePanel } from "@/components/landing/choice-panel";
import { PlanningLog } from "@/components/landing/planning-log";
import {
  DEFAULT_BUDGET,
  buildTripOptions,
  type PartKey,
  type TripOption,
} from "@/lib/trip-options";
import {
  DEMO_PACE,
  DEMO_PICKS,
  QUICK_PACE,
  SEARCH_STEPS,
  TOTAL_STEP,
  type LogEntry,
  type PlannerPhase,
} from "@/lib/trip-script";
import { cn } from "@/lib/utils";

type Selections = Partial<Record<PartKey, string>>;

const DEMO_SELECTIONS: Selections = {
  flight: "flex",
  transport: "taxis",
  stay: "studio",
  experiences: "food",
};

const ALL_UNLOCKED: Record<PartKey, boolean> = {
  flight: true,
  transport: true,
  stay: true,
  experiences: true,
};

const NONE_UNLOCKED: Record<PartKey, boolean> = {
  flight: false,
  transport: false,
  stay: false,
  experiences: false,
};

/** How long the guided tooltip stays on each step before moving on by itself. */
const STEP_AUTO_MS = 5600;

const GUIDES: { target: string; text: string }[] = [
  {
    target: "budget",
    text: "Drag the slider or tap a preset — the whole trip re-prices to match.",
  },
  {
    target: "log",
    text: "Watch the AI check flights, stays and experiences against your number.",
  },
  {
    target: "choose",
    text: "Open a category and swap any pick — anything over budget locks itself.",
  },
];

function formatMoney(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

export function TripBuilder() {
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.3 });
  const reduce = useReducedMotion();

  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [phase, setPhase] = useState<PlannerPhase>("done");
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [selections, setSelections] = useState<Selections>(DEMO_SELECTIONS);
  const [unlocked, setUnlocked] =
    useState<Record<PartKey, boolean>>(ALL_UNLOCKED);
  const [openPart, setOpenPart] = useState<PartKey | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const runIdRef = useRef(0);
  const startedRef = useRef(false);

  /** Guided tour of the demo: cycles through the three columns. */
  const [guideStep, setGuideStep] = useState(0);
  const [guidePaused, setGuidePaused] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(false);
  const [anchorRects, setAnchorRects] = useState<
    Record<string, { left: number; top: number; width: number; height: number }>
  >({});

  /** Every price is derived from the budget, so changing it re-prices the whole trip. */
  const parts = useMemo(() => buildTripOptions(budget), [budget]);

  const findOption = useCallback(
    (partKey: PartKey, optionId: string): TripOption | undefined =>
      parts.find((part) => part.key === partKey)?.options.find(
        (option) => option.id === optionId,
      ),
    [parts],
  );

  const selectedOptions = useMemo(() => {
    const result: Partial<Record<PartKey, TripOption>> = {};
    for (const part of parts) {
      const id = selections[part.key];
      result[part.key] = part.options.find((option) => option.id === id);
    }
    return result;
  }, [parts, selections]);

  const total = useMemo(
    () =>
      parts.reduce(
        (sum, part) => sum + (selectedOptions[part.key]?.price ?? 0),
        0,
      ),
    [parts, selectedOptions],
  );

  const partsSpent = useMemo(
    () => parts.map((part) => selectedOptions[part.key]?.price ?? 0),
    [parts, selectedOptions],
  );

  const remaining = budget - total;

  const committedFor = useCallback(
    (key: PartKey) =>
      parts.reduce(
        (sum, part) =>
          part.key === key ? sum : sum + (selectedOptions[part.key]?.price ?? 0),
        0,
      ),
    [parts, selectedOptions],
  );

  const buildEntriesFor = useCallback(
    (budgetValue: number, picks: Selections): LogEntry[] => {
      const priced = buildTripOptions(budgetValue);
      const pickEntries: LogEntry[] = [];
      for (const part of priced) {
        const id = picks[part.key];
        const option = part.options.find((item) => item.id === id);
        if (!option) continue;
        pickEntries.push({
          id: `pick-${part.key}`,
          kind: "pick",
          part: part.key,
          label: `Locked in ${option.name}`,
          meta: formatMoney(option.price),
          status: "done",
        });
      }
      const totalPicked = priced.reduce((sum, part) => {
        const id = picks[part.key];
        const option = part.options.find((item) => item.id === id);
        return sum + (option?.price ?? 0);
      }, 0);
      const left = budgetValue - totalPicked;

      return [
        ...SEARCH_STEPS.map((step) => ({
          id: step.id,
          kind: "search" as const,
          part: step.part,
          label: step.label,
          meta: step.meta,
          status: "done" as const,
        })),
        ...pickEntries,
        {
          id: "total",
          kind: "total" as const,
          label: "Adding it up",
          detail:
            totalPicked > 0
              ? `Best fit ${formatMoney(totalPicked)} · ${formatMoney(Math.abs(left))} ${left >= 0 ? "left" : "over"}`
              : undefined,
          meta: TOTAL_STEP.meta,
          status: "done" as const,
        },
      ];
    },
    [],
  );

  /** All options fit within the budget, so keep the selected option for each part. */
  const repriceSelections = useCallback(
    (next: Selections, budgetValue: number) => {
      const priced = buildTripOptions(budgetValue);
      const result: Selections = {};
      for (const part of priced) {
        const id = next[part.key];
        if (!id) continue;
        const option = part.options.find((item) => item.id === id);
        if (option && option.price <= budgetValue) result[part.key] = id;
      }
      return result;
    },
    [],
  );

  const cancelRun = useCallback(() => {
    runIdRef.current += 1;
    setIsPlaying(false);
  }, []);

  /** Reveals the search log; resolves true if the run is still current. */
  const runSearch = useCallback(
    async (runId: number, budgetValue: number, pace: "demo" | "quick") => {
      const wait = (ms: number) =>
        new Promise<void>((resolve) => window.setTimeout(resolve, ms));
      const alive = () => runIdRef.current === runId;
      const priced = buildTripOptions(budgetValue);

      setEntries([]);
      setUnlocked(NONE_UNLOCKED);
      setOpenPart(null);
      setPhase("searching");
      await wait(pace === "demo" ? 380 : 60);
      if (!alive()) return false;

      for (const step of SEARCH_STEPS) {
        const part = step.part
          ? priced.find((item) => item.key === step.part)
          : undefined;
        const detail =
          step.id === "budget"
            ? `5 nights in Lisbon, flying from London · ${formatMoney(budgetValue)} total`
            : part
              ? `${step.detail.split(" · ")[0]} · prices scaled to your budget`
              : step.detail;

        setEntries((prev) => [
          ...prev,
          {
            id: step.id,
            kind: "search",
            part: step.part,
            label: step.label,
            detail,
            meta: step.meta,
            status: "active",
          },
        ]);

        await wait(pace === "demo" ? step.runMs : QUICK_PACE.runMs);
        if (!alive()) return false;

        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === step.id
              ? { ...entry, status: "done", detail: undefined }
              : entry,
          ),
        );

        if (step.part) {
          const partKey = step.part;
          setUnlocked((prev) => ({ ...prev, [partKey]: true }));
        }

        await wait(pace === "demo" ? DEMO_PACE.gapMs : QUICK_PACE.gapMs);
        if (!alive()) return false;
      }

      return true;
    },
    [],
  );

  const runDemo = useCallback(async () => {
    const runId = ++runIdRef.current;
    setIsPlaying(true);

    const wait = (ms: number) =>
      new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    const alive = () => runIdRef.current === runId;

    setPhase("budget");
    setSelections({});
    setUnlocked(NONE_UNLOCKED);
    setOpenPart(null);
    setEntries([]);
    setBudget(450);

    await wait(220);
    if (!alive()) return;

    const budgetAnimation = animate(450, DEFAULT_BUDGET, {
      duration: 900,
      ease: [0.32, 0.08, 0.24, 1],
      onUpdate: (latest) => {
        if (alive()) setBudget(Math.round(latest / 10) * 10);
      },
    });
    await wait(1000);
    if (!alive()) {
      budgetAnimation.stop();
      return;
    }
    setBudget(DEFAULT_BUDGET);

    const searched = await runSearch(runId, DEFAULT_BUDGET, "demo");
    if (!searched) return;

    setPhase("choosing");

    const priced = buildTripOptions(DEFAULT_BUDGET);
    const picked: Selections = {};
    let running = 0;

    for (const pick of DEMO_PICKS) {
      setOpenPart(pick.part);
      await wait(DEMO_PACE.pickMs);
      if (!alive()) return;

      const part = priced.find((item) => item.key === pick.part);
      const option = part?.options.find((item) => item.id === pick.optionId);
      if (!option) continue;
      if (running + option.price > DEFAULT_BUDGET) continue;

      running += option.price;
      picked[pick.part] = pick.optionId;

      setSelections((prev) => ({ ...prev, [pick.part]: pick.optionId }));
      setOpenPart(null);
      setEntries((prev) => [
        ...prev,
        {
          id: `pick-${pick.part}`,
          kind: "pick",
          part: pick.part,
          label: `Locked in ${option.name}`,
          meta: formatMoney(option.price),
          status: "done",
        },
      ]);

      await wait(DEMO_PACE.afterPickMs);
      if (!alive()) return;
    }

    setEntries((prev) => [
      ...prev,
      {
        id: "total",
        kind: "total",
        label: "Adding it up",
        detail: `Best fit ${formatMoney(running)} · ${formatMoney(DEFAULT_BUDGET - running)} left`,
        meta: TOTAL_STEP.meta,
        status: "active",
      },
    ]);
    await wait(DEMO_PACE.totalMs);
    if (!alive()) return;

    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === "total"
          ? { ...entry, status: "done", detail: undefined }
          : entry,
      ),
    );
    setPhase("done");
    setIsPlaying(false);
  }, [runSearch]);

  useEffect(() => {
    if (!inView || reduce || startedRef.current) return;
    startedRef.current = true;
    void runDemo();
  }, [inView, reduce, runDemo]);

  /** Track the three column anchors so the guide tooltip can point at them. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const measure = () => {
      const rootRect = root.getBoundingClientRect();
      const next: Record<
        string,
        { left: number; top: number; width: number; height: number }
      > = {};
      for (const guide of GUIDES) {
        const el = root.querySelector<HTMLElement>(
          `[data-guide="${guide.target}"]`,
        );
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        next[guide.target] = {
          left: rect.left - rootRect.left,
          top: rect.top - rootRect.top,
          width: rect.width,
          height: rect.height,
        };
      }
      setAnchorRects(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, []);

  /** Advance the guide on its own, unless paused, dismissed or scrolled away. */
  useEffect(() => {
    if (guideDismissed || guidePaused || !inView) return;
    const id = window.setTimeout(
      () => setGuideStep((step) => (step + 1) % GUIDES.length),
      STEP_AUTO_MS,
    );
    return () => window.clearTimeout(id);
  }, [guideStep, guidePaused, guideDismissed, inView]);

  const handleBudgetChange = (value: number) => {
    const runId = ++runIdRef.current;
    setIsPlaying(false);
    setBudget(value);

    const nextSelections = repriceSelections(selections, value);
    setSelections(nextSelections);

    if (reduce) {
      setEntries(buildEntriesFor(value, nextSelections));
      setUnlocked(ALL_UNLOCKED);
      setPhase("done");
      return;
    }

    void (async () => {
      const searched = await runSearch(runId, value, "quick");
      if (!searched) return;
      setEntries(buildEntriesFor(value, nextSelections));
      setUnlocked(ALL_UNLOCKED);
      setPhase("done");
    })();
  };

  const handleSelect = (partKey: PartKey, optionId: string) => {
    const option = findOption(partKey, optionId);
    if (!option) return;
    if (committedFor(partKey) + option.price > budget) return;

    cancelRun();
    const nextSelections: Selections = { ...selections, [partKey]: optionId };
    setSelections(nextSelections);

    if (phase !== "choosing" && phase !== "done") {
      setPhase("choosing");
    }

    setEntries((prev) => {
      const base = prev.filter((entry) => entry.id !== `pick-${partKey}`);
      const next = [
        ...base,
        {
          id: `pick-${partKey}`,
          kind: "pick" as const,
          part: partKey,
          label: `Locked in ${option.name}`,
          meta: formatMoney(option.price),
          status: "done" as const,
        },
      ];
      const totalEntry = next.find((entry) => entry.id === "total");
      if (totalEntry) {
        const picked = parts.reduce((sum, part) => {
          const id = nextSelections[part.key];
          const pickedOption = part.options.find((item) => item.id === id);
          return sum + (pickedOption?.price ?? 0);
        }, 0);
        const left = budget - picked;
        return next.map((entry) =>
          entry.id === "total"
            ? {
                ...entry,
                detail: `Best fit ${formatMoney(picked)} · ${formatMoney(Math.abs(left))} ${left >= 0 ? "left" : "over"}`,
              }
            : entry,
        );
      }
      return next;
    });

    // Collapse the part that was just picked and open the next one that still
    // needs a choice and has at least one affordable option.
    const partIndex = parts.findIndex((part) => part.key === partKey);
    const ordered = [...parts.slice(partIndex + 1), ...parts.slice(0, partIndex)];
    const spent = parts.reduce((sum, part) => {
      const id = nextSelections[part.key];
      const pickedOption = part.options.find((item) => item.id === id);
      return sum + (pickedOption?.price ?? 0);
    }, 0);
    const nextOpen =
      ordered.find((part) => {
        if (nextSelections[part.key]) return false;
        const left = budget - spent;
        return part.options.some((option) => option.price <= left);
      })?.key ?? null;
    setOpenPart(nextOpen);
  };

  const handleTogglePart = (part: PartKey) => {
    cancelRun();
    setOpenPart((current) => (current === part ? null : part));
  };

  const guide = GUIDES[guideStep];
  const anchor = anchorRects[guide.target];

  return (
    <div className="relative mt-14 w-full max-w-5xl">
      {/* Sticker callout — stuck on the corner of the demo */}
      <div className="relative z-10 mb-[-14px] flex justify-center sm:mb-[-18px]">
        <div className="sticker-float inline-flex items-center gap-2 rounded-full border-[3px] border-white bg-lagoon-300 px-3.5 py-1.5 font-display text-[11px] font-bold tracking-[0.06em] text-ink uppercase shadow-[0_10px_24px_-10px_rgb(30_22_17/0.45),0_0_0_1px_rgb(30_22_17/0.08)] [--sticker-rotate:-3deg] sm:px-4 sm:py-2 sm:text-xs">
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className="size-4 shrink-0 text-ink"
          >
            <path
              d="M32 4c2.4 15 8.6 23.6 28 28-19.4 4.4-25.6 13-28 28-2.4-15-8.6-23.6-28-28 19.4-4.4 25.6-13 28-28Z"
              fill="currentColor"
            />
          </svg>
          Test the demo yourself
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className="size-3 shrink-0 text-lagoon-deep"
          >
            <path
              d="M32 4c2.4 15 8.6 23.6 28 28-19.4 4.4-25.6 13-28 28-2.4-15-8.6-23.6-28-28 19.4-4.4 25.6-13 28-28Z"
              fill="currentColor"
            />
          </svg>
        </div>
      </div>

      <div
        ref={rootRef}
        id="budget"
        className="relative w-full scroll-mt-28 overflow-hidden rounded-2xl border border-line-dark bg-ink-950 text-left text-white"
        aria-label="Interactive trip budget demo"
      >
        {/* Header strip */}
        <div className="flex items-center justify-between gap-3 border-b border-line-dark px-5 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold tracking-[-0.02em] text-white">
              <svg viewBox="0 0 32 32" aria-hidden="true" className="size-5 shrink-0 text-on-dark">
                <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
                <path d="M8.5 21.5c2.4 0 3.4-2.6 4.2-5 1-3 2.3-5.5 5.3-5.5 1.6 0 2.6.8 3.4 1.9" fill="none" stroke="var(--lagoon-300)" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="9" cy="21.5" r="2" fill="var(--lagoon-300)" />
                <path d="M18.4 20.8l2.3 2.3 4.4-4.9" fill="none" stroke="#0b161c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              doable<span className="text-lagoon-300">.</span>
            </span>
            <span className="h-3 w-px bg-white/15" aria-hidden="true" />
            <span className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
              London → Lisbon · 5 nights
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void runDemo()}
              disabled={isPlaying}
              className="focus-ring inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[10px] tracking-[0.1em] text-on-dark-subtle uppercase transition-colors hover:text-white disabled:opacity-40"
            >
              <RotateCcw
                aria-hidden="true"
                className={cn("size-3", isPlaying && "animate-spin")}
              />
              {isPlaying ? "Playing" : "Replay"}
            </button>
          </div>
        </div>

        {/* Three columns — fixed height on desktop, options accordion inside */}
        <div className="grid divide-y divide-line-dark lg:h-[34.5rem] lg:grid-cols-[0.82fr_1.02fr_1.16fr] lg:divide-x lg:divide-y-0">
          <div
            data-guide="budget"
            className="relative"
            onMouseEnter={() => {
              setGuideStep(0);
              setGuidePaused(true);
            }}
            onMouseLeave={() => setGuidePaused(false)}
          >
            <BudgetPanel
              budget={budget}
              total={total}
              active={phase === "budget"}
              onBudgetChange={handleBudgetChange}
              partsSpent={partsSpent}
            />
          </div>

          <div
            data-guide="log"
            className="relative"
            onMouseEnter={() => {
              setGuideStep(1);
              setGuidePaused(true);
            }}
            onMouseLeave={() => setGuidePaused(false)}
          >
            <PlanningLog
              phase={phase}
              entries={entries}
              budget={budget}
              total={total}
              remaining={remaining}
              reduce={Boolean(reduce)}
            />
          </div>

          <div
            data-guide="choose"
            className="relative"
            onMouseEnter={() => {
              setGuideStep(2);
              setGuidePaused(true);
            }}
            onMouseLeave={() => setGuidePaused(false)}
          >
            <ChoicePanel
              budget={budget}
              total={total}
              remaining={remaining}
              parts={parts}
              selections={selections}
              unlocked={unlocked}
              openPart={openPart}
              onTogglePart={handleTogglePart}
              onSelect={handleSelect}
              committedFor={committedFor}
            />
          </div>
        </div>

        {/* Guided spotlight — ring around the active column (desktop only) */}
        {!guideDismissed && anchor ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 hidden transition-[left,top,width,height] duration-300 ease-out lg:block"
            style={{
              left: anchor.left,
              top: anchor.top,
              width: anchor.width,
              height: anchor.height,
            }}
          >
            <div className="absolute inset-x-2 inset-y-2 rounded-xl ring-2 ring-lagoon-300/75 ring-offset-2 ring-offset-ink-950" />
          </div>
        ) : null}

        {/* Guided tip bar — docked below the columns so nothing gets covered */}
        {!guideDismissed ? (
          <div
            aria-live="polite"
            className="flex flex-col gap-2.5 border-t border-line-dark bg-ink-900 px-5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
          >
            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-lagoon-300 uppercase">
              <Lightbulb aria-hidden="true" className="size-3.5" />
              Tip {guideStep + 1} of {GUIDES.length}
            </span>
            <p
              key={guideStep}
              className="guide-text-in min-w-0 flex-1 text-xs leading-relaxed font-medium text-on-dark"
            >
              {guide.text}
            </p>
            <div className="flex shrink-0 items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {GUIDES.map((item, index) => (
                  <button
                    key={item.target}
                    type="button"
                    aria-label={`Show tip ${index + 1}`}
                    onClick={() => setGuideStep(index)}
                    className={cn(
                      "focus-ring h-1.5 rounded-full transition-all",
                      index === guideStep
                        ? "w-5 bg-lagoon-300"
                        : "w-1.5 bg-white/25 hover:bg-white/50",
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setGuideDismissed(true)}
                className="focus-ring rounded-md px-1.5 py-1 font-mono text-[10px] tracking-[0.1em] text-on-dark-subtle uppercase transition-colors hover:text-white"
              >
                Got it
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
