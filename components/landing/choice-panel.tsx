"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BedDouble,
  Car,
  Check,
  ChevronDown,
  Lock,
  Plane,
  Ticket,
  TriangleAlert,
} from "lucide-react";
import type { PartKey, TripOption, TripPart } from "@/lib/trip-options";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const PART_ICONS: Record<PartKey, typeof Plane> = {
  flight: Plane,
  transport: Car,
  stay: BedDouble,
  experiences: Ticket,
};

type ChoicePanelProps = {
  budget: number;
  total: number;
  remaining: number;
  parts: TripPart[];
  selections: Partial<Record<PartKey, string>>;
  unlocked: Record<PartKey, boolean>;
  openPart: PartKey | null;
  onTogglePart: (part: PartKey) => void;
  onSelect: (part: PartKey, optionId: string) => void;
  committedFor: (key: PartKey) => number;
};

function OptionRow({
  part,
  option,
  selected,
  affordable,
  availableLeft,
  onSelect,
}: {
  part: PartKey;
  option: TripOption;
  selected: boolean;
  affordable: boolean;
  availableLeft: number;
  onSelect: () => void;
}) {
  const showImage =
    Boolean(option.image) && (part === "stay" || part === "experiences");

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={!affordable}
      disabled={!affordable}
      onClick={onSelect}
      className={cn(
        "focus-ring flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
        selected
          ? "border-white bg-white text-black"
          : affordable
            ? "border-line-dark text-white hover:border-white/45"
            : "cursor-not-allowed border-line-dark text-on-dark-faint",
      )}
    >
      {showImage ? (
        <span
          className={cn(
            "relative size-7 shrink-0 overflow-hidden rounded bg-white/10 grayscale",
            !affordable && "opacity-25",
          )}
        >
          <Image
            src={option.image as string}
            alt=""
            fill
            sizes="28px"
            className="object-cover"
          />
        </span>
      ) : null}

      <span className="min-w-0 flex-1">
        {part === "flight" ? (
          <>
            <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-tight font-semibold">
              <span>{option.airline}</span>
              <span className="font-medium opacity-75">
                {option.depart} {option.from}
              </span>
              <ArrowRight aria-hidden="true" className="size-2.5 opacity-45" />
              <span className="font-medium opacity-75">
                {option.arrive} {option.to}
              </span>
            </span>
            <span
              className={cn(
                "mt-0.5 block truncate text-[10px]",
                selected
                  ? "text-black/60"
                  : affordable
                    ? "text-on-dark-subtle"
                    : "text-on-dark-faint",
              )}
            >
              {affordable
                ? `${option.duration} · ${option.stops} · ${option.detail}`
                : `Over budget · needs $${option.price}, only $${Math.max(availableLeft, 0)} left`}
            </span>
          </>
        ) : (
          <>
            <span className="block truncate text-[11px] leading-tight font-semibold">
              {option.name}
            </span>
            <span
              className={cn(
                "mt-0.5 block truncate text-[10px]",
                selected
                  ? "text-black/60"
                  : affordable
                    ? "text-on-dark-subtle"
                    : "text-on-dark-faint",
              )}
            >
              {affordable
                ? option.detail
                : `Over budget · needs $${option.price}, only $${Math.max(availableLeft, 0)} left`}
            </span>
          </>
        )}
      </span>

      <span className="shrink-0 font-price text-xs font-semibold tabular-nums">
        ${option.price}
      </span>

      <span
        aria-hidden="true"
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full border",
          selected
            ? "border-black bg-black text-white"
            : affordable
              ? "border-white/25"
              : "border-line-dark",
        )}
      >
        {selected ? (
          <Check className="size-2.5" strokeWidth={3} />
        ) : !affordable ? (
          <Lock className="size-2.5" />
        ) : null}
      </span>
    </button>
  );
}

export function ChoicePanel({
  budget,
  total,
  remaining,
  parts,
  selections,
  unlocked,
  openPart,
  onTogglePart,
  onSelect,
  committedFor,
}: ChoicePanelProps) {
  const hasSelection = total > 0;
  const fits = hasSelection && remaining >= 0;

  return (
    <div className="flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-mono text-[11px] tracking-[0.14em] text-on-dark-subtle uppercase">
          03 — Choose
        </p>
        <span className="font-mono text-[10px] text-on-dark-faint">
          {Object.keys(selections).length} of {parts.length} picked
        </span>
      </div>

      <ScrollArea
        tone="dark"
        className="mt-2 min-h-0 flex-1"
        viewportClassName="pr-1"
        contentClassName="space-y-0.5"
      >
        {parts.map((part) => {
          const Icon = PART_ICONS[part.key];
          const chosen = part.options.find(
            (option) => option.id === selections[part.key],
          );
          const isUnlocked = unlocked[part.key];
          const isOpen = openPart === part.key && isUnlocked;
          const availableLeft = budget - committedFor(part.key);
          const lockedCount = part.options.filter(
            (option) => option.price > availableLeft,
          ).length;

          return (
            <div
              key={part.key}
              className={cn(
                "rounded-lg border transition-colors",
                isOpen
                  ? "border-line-dark bg-white/[0.02]"
                  : "border-transparent hover:border-line-dark",
                !isUnlocked && "opacity-40",
              )}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                disabled={!isUnlocked}
                onClick={() => onTogglePart(part.key)}
                className="focus-ring flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left"
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md border",
                    chosen
                      ? "border-white bg-white text-black"
                      : "border-line-dark text-on-dark-subtle",
                  )}
                >
                  {chosen ? (
                    <Check
                      aria-hidden="true"
                      className="size-3"
                      strokeWidth={2.5}
                    />
                  ) : (
                    <Icon aria-hidden="true" className="size-3" />
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
                    {part.label}
                  </span>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={chosen?.id ?? (isUnlocked ? "empty" : "searching")}
                      initial={{ opacity: 0, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -2 }}
                      transition={{ duration: 0.14 }}
                      className={cn(
                        "block truncate text-xs",
                        chosen ? "font-medium text-white" : "text-on-dark-subtle",
                      )}
                    >
                      {chosen
                        ? chosen.name
                        : isUnlocked
                          ? "Choose an option"
                          : "Searching…"}
                    </motion.span>
                  </AnimatePresence>
                </span>

                {chosen && (
                  <span className="shrink-0 font-price text-sm font-semibold text-white tabular-nums">
                    ${chosen.price}
                  </span>
                )}

                {isUnlocked && (
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-3.5 shrink-0 text-on-dark-faint transition-transform",
                      isOpen && "rotate-180",
                    )}
                  />
                )}
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-1 px-2 pt-0.5 pb-2">
                      {part.options.map((option) => (
                        <OptionRow
                          key={option.id}
                          part={part.key}
                          option={option}
                          selected={selections[part.key] === option.id}
                          affordable={option.price <= availableLeft}
                          availableLeft={availableLeft}
                          onSelect={() => onSelect(part.key, option.id)}
                        />
                      ))}
                      {lockedCount > 0 && (
                        <p className="inline-flex items-center gap-1.5 pt-0.5 text-[10px] text-on-dark-faint">
                          <Lock aria-hidden="true" className="size-2.5" />
                          {lockedCount === 1
                            ? "1 option is locked — it would go over your budget."
                            : `${lockedCount} options are locked — they would go over your budget.`}
                        </p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </ScrollArea>

      <div className="mt-3 flex items-end justify-between gap-3 border-t border-dashed border-line-dark pt-3">
        <div>
          <p className="font-mono text-[10px] tracking-[0.12em] text-on-dark-subtle uppercase">
            Whole trip
          </p>
          {hasSelection && fits ? (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-white tabular-nums">
              <Check aria-hidden="true" className="size-3" />
              Fits your budget · ${remaining.toLocaleString("en-US")} left
            </p>
          ) : hasSelection ? (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-white tabular-nums">
              <TriangleAlert aria-hidden="true" className="size-3" />
              Over budget by ${Math.abs(remaining).toLocaleString("en-US")}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-on-dark-subtle">
              Pick options to see your total
            </p>
          )}
        </div>
        <p className="font-price text-3xl font-semibold tracking-tight text-white tabular-nums">
          <span className="text-on-dark-subtle">$</span>
          {total.toLocaleString("en-US")}
        </p>
      </div>
    </div>
  );
}
