"use client";

import {
  BedDouble,
  CarTaxiFront,
  Check,
  ChevronRight,
  LoaderCircle,
  Plane,
  Plus,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import type {
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
} from "@/lib/journey-types";
import { experienceIdsOf } from "@/lib/journey-engine";
import { providerById } from "@/lib/providers";
import { ProviderMark } from "@/components/dashboard/provider-mark";
import { cn } from "@/lib/utils";

const PART_ICONS: Record<JourneyPartKey, typeof Plane> = {
  flight: Plane,
  transport: CarTaxiFront,
  stay: BedDouble,
  experience: Ticket,
};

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
  onBookNow,
  busy,
  pendingPick,
}: {
  plan: JourneyPlan;
  activePart: JourneyPartKey;
  onActivePart: (part: JourneyPartKey) => void;
  onAmend: (part: JourneyPartKey, optionId: string, action?: PickAction) => void;
  onBookNow?: () => void;
  busy: boolean;
  pendingPick: PendingPick;
}) {
  const active =
    plan.parts.find((p) => p.key === activePart) ?? plan.parts[0];
  if (!active) return null;

  const order = plan.parts.map((p) => p.key);
  const activeIndex = order.indexOf(active.key);
  const nextKey = order[(activeIndex + 1) % order.length];
  const nextPart = plan.parts.find((p) => p.key === nextKey);
  const isLastStep = activeIndex === order.length - 1;
  const left = plan.budget - plan.total;
  const isExperienceTab = active.key === "experience";

  const selectedExperienceIds = experienceIdsOf(plan.selections);

  const spentElsewhere = (part: JourneyPart) =>
    plan.parts.reduce((sum, other) => {
      if (other.key === part.key) return sum;
      return sum + spentOnPart(plan, other.key);
    }, 0);

  const activeSpent = spentOnPart(plan, active.key);
  const activeCount =
    isExperienceTab
      ? selectedExperienceIds.length
      : active.options.some((o) => o.id === plan.selections[active.key])
        ? 1
        : 0;

  return (
    <div className="card-shadow overflow-hidden rounded-2xl border border-ink/[0.08] bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-clay text-terracotta-deep">
            <Sparkles aria-hidden="true" className="size-3.5" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-semibold text-ink">
              Your trip options
            </span>
            <span className="block truncate text-[11px] text-ink/50">
              Pick any card to swap it in — the total updates live
            </span>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-ink px-2.5 py-1 font-mono text-[11px] font-semibold text-white tabular-nums">
            {money(plan.total)}
            <span className="font-normal text-white/55"> of {money(plan.budget)}</span>
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums",
              left >= 0
                ? "bg-sage-mist text-sage-deep"
                : "bg-clay text-terracotta-deep",
            )}
          >
            {left >= 0 ? `${money(left)} left` : `${money(Math.abs(left))} over`}
          </span>
        </div>
      </div>

      {/* Step tabs */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-ink/[0.06] bg-cream/50 p-2 sm:grid-cols-4">
        {plan.parts.map((part) => {
          const Icon = PART_ICONS[part.key];
          const isExp = part.key === "experience";
          const selected = part.options.find(
            (o) => o.id === plan.selections[part.key],
          );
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
              onClick={() => onActivePart(part.key)}
              aria-pressed={isActive}
              className={cn(
                "focus-ring rounded-xl border px-2.5 py-2 text-left transition-all",
                isActive
                  ? "border-terracotta/50 bg-white shadow-[0_8px_20px_-14px_rgb(180_71_31/0.55)]"
                  : "border-transparent bg-transparent hover:border-ink/[0.08] hover:bg-white/70",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.1em] text-ink/45 uppercase">
                  <Icon aria-hidden="true" className="size-3" />
                  {part.label}
                </span>
                {isUpdating ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 animate-spin text-terracotta"
                  />
                ) : (
                  <span
                    className={cn(
                      "grid size-4 place-items-center rounded-full",
                      isActive
                        ? "bg-terracotta text-white"
                        : "bg-sage-mist text-sage-deep",
                    )}
                  >
                    {isExp && expCount > 1 ? (
                      <span className="font-mono text-[8px] font-bold leading-none">
                        {expCount}
                      </span>
                    ) : (
                      <Check aria-hidden="true" className="size-2.5" />
                    )}
                  </span>
                )}
              </span>
              <span className="mt-1 block truncate text-xs font-semibold text-ink">
                {title}
              </span>
              <span className="mt-0.5 flex items-center justify-between text-[11px] text-ink/50">
                <span className="font-mono font-semibold text-ink/70 tabular-nums">
                  {money(spentOnPart(plan, part.key))}
                </span>
                {isActive && (
                  <span className="text-[10px] font-semibold text-terracotta-deep">
                    Viewing
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Multi-select hint for experiences */}
      {isExperienceTab && (
        <div className="flex items-center justify-between gap-2 border-t border-ink/[0.06] bg-sage-mist/50 px-4 py-2">
          <span className="text-[11px] font-medium text-sage-deep">
            {selectedExperienceIds.length > 1
              ? `${selectedExperienceIds.length} experiences selected · tap one to remove it`
              : "You can pick more than one experience if your budget allows"}
          </span>
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-ink/60 tabular-nums">
            {money(activeSpent)} of {money(plan.budget)} budget
          </span>
        </div>
      )}

      {/* Option cards for the active step */}
      <div className="grid gap-2 border-t border-ink/[0.06] p-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {active.options.map((option) => {
          const isSelected = isExperienceTab
            ? selectedExperienceIds.includes(option.id)
            : option.id === plan.selections[active.key];
          // For experiences, adding costs the option's price; replacing swaps the whole set.
          const otherSpend = spentElsewhere(active);
          const ownSpend = isExperienceTab
            ? selectedExperienceIds
                .filter((id) => id !== option.id)
                .reduce(
                  (sum, id) =>
                    sum +
                    (active.options.find((o) => o.id === id)?.price ?? 0),
                  0,
                )
            : activeSpent;
          const totalIfPicked = otherSpend + ownSpend + option.price;
          const fits = totalIfPicked <= plan.budget;
          const onlyExperience =
            isExperienceTab &&
            isSelected &&
            selectedExperienceIds.length <= 1;
          const disabled = busy || (!fits && !isSelected) || onlyExperience;
          const provider = option.provider ? providerById(option.provider) : null;
          const meta = option.meta ?? [];
          const isPending =
            busy &&
            pendingPick?.part === active.key &&
            pendingPick.optionId === option.id;
          const action: PickAction = isExperienceTab
            ? isSelected
              ? "remove"
              : "add"
            : "select";

          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => onAmend(active.key, option.id, action)}
              aria-pressed={isExperienceTab ? isSelected : undefined}
              className={cn(
                "focus-ring group relative flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all",
                isSelected
                  ? "border-terracotta shadow-[0_0_0_1px_var(--terracotta),0_10px_24px_-14px_rgb(180_71_31/0.5)]"
                  : disabled
                    ? "cursor-not-allowed border-ink/[0.06] opacity-55"
                    : "border-ink/[0.08] hover:-translate-y-0.5 hover:border-terracotta/40 hover:shadow-[0_10px_24px_-16px_rgb(43_33_27/0.35)]",
                isPending && "border-terracotta",
              )}
            >
              {option.image ? (
                <span className="relative block h-28 w-full overflow-hidden bg-clay">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={option.image}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <span className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent" />
                  {option.tag && (
                    <span className="absolute top-2 left-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-ink shadow-sm">
                      {option.tag}
                    </span>
                  )}
                  {(isSelected || isPending) && (
                    <span
                      className={cn(
                        "absolute top-2 right-2 grid size-5 place-items-center rounded-full text-white shadow-md",
                        isSelected && isExperienceTab
                          ? "bg-sage-deep"
                          : "bg-terracotta",
                      )}
                    >
                      {isPending ? (
                        <LoaderCircle
                          aria-hidden="true"
                          className="size-3 animate-spin"
                        />
                      ) : isExperienceTab ? (
                        <X aria-hidden="true" className="size-3" />
                      ) : (
                        <Check aria-hidden="true" className="size-3" />
                      )}
                    </span>
                  )}
                  {provider && (
                    <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2 py-0.5 shadow-sm">
                      <ProviderMark provider={provider} size="xs" />
                      <span className="text-[10px] font-semibold text-ink/70">
                        {provider.name}
                      </span>
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex items-start justify-between gap-2 px-3.5 pt-3">
                  {provider ? (
                    <span className="inline-flex items-center gap-1.5">
                      <ProviderMark provider={provider} size="sm" />
                      <span className="text-[10px] font-semibold text-ink/55">
                        {provider.name}
                      </span>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="flex items-center gap-1.5">
                    {option.tag && (
                      <span className="rounded-full bg-clay px-2 py-0.5 text-[10px] font-semibold text-terracotta-deep">
                        {option.tag}
                      </span>
                    )}
                    {(isSelected || isPending) && (
                      <span
                        className={cn(
                          "grid size-5 place-items-center rounded-full text-white",
                          isSelected && isExperienceTab
                            ? "bg-sage-deep"
                            : "bg-terracotta",
                        )}
                      >
                        {isPending ? (
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-3 animate-spin"
                          />
                        ) : isExperienceTab ? (
                          <X aria-hidden="true" className="size-3" />
                        ) : (
                          <Check aria-hidden="true" className="size-3" />
                        )}
                      </span>
                    )}
                  </span>
                </span>
              )}

              <span className="flex flex-1 flex-col gap-1.5 px-3.5 py-3">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
                    {option.name}
                  </span>
                  <span className="shrink-0 font-display text-sm font-semibold text-ink tabular-nums">
                    {isExperienceTab && isSelected ? "+" : ""}
                    {money(option.price)}
                  </span>
                </span>
                <span className="block truncate text-[11px] leading-snug text-ink/55">
                  {option.detail}
                  {!fits && !isSelected ? " · over budget" : ""}
                  {onlyExperience ? " · at least one needed" : ""}
                </span>

                {meta.length > 0 && (
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {meta.map((item) => (
                      <span
                        key={item}
                        className="rounded-md bg-cream px-1.5 py-0.5 text-[10px] font-medium text-ink/60"
                      >
                        {item}
                      </span>
                    ))}
                  </span>
                )}

                {option.features?.length ? (
                  <span className="flex flex-wrap gap-1">
                    {option.features.slice(0, 4).map((feature) => (
                      <span
                        key={feature}
                        className="inline-flex items-center gap-1 rounded-full bg-sage-mist px-2 py-0.5 text-[10px] font-semibold text-sage-deep"
                      >
                        <Sparkles aria-hidden="true" className="size-2.5" />
                        {feature}
                      </span>
                    ))}
                  </span>
                ) : null}

                {isExperienceTab && !disabled && (
                  <span
                    className={cn(
                      "mt-0.5 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors",
                      isSelected
                        ? "bg-cream text-ink/55 group-hover:bg-clay group-hover:text-terracotta-deep"
                        : "bg-sage-mist text-sage-deep group-hover:bg-sage group-hover:text-white",
                    )}
                  >
                    {isSelected ? (
                      <>
                        <X aria-hidden="true" className="size-2.5" />
                        Remove
                      </>
                    ) : (
                      <>
                        <Plus aria-hidden="true" className="size-2.5" />
                        Add experience
                      </>
                    )}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/[0.06] bg-cream/40 px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[11px] text-ink/50">
          {busy
            ? "Applying your pick — the other steps stay right here"
            : isExperienceTab
              ? `${activeCount} experience${activeCount === 1 ? "" : "s"} in your plan`
              : "All picks are included in your whole-trip total"}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {isLastStep && onBookNow ? (
            <button
              type="button"
              onClick={onBookNow}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#3a2c24]"
            >
              Book now
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                {money(plan.total)}
              </span>
              <ChevronRight aria-hidden="true" className="size-3" />
            </button>
          ) : (
            <>
              {nextPart && nextPart.key !== active.key && (
                <button
                  type="button"
                  onClick={() => onActivePart(nextPart.key)}
                  className="focus-ring inline-flex items-center gap-1 rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink/70 transition-colors hover:border-terracotta/40 hover:text-terracotta-deep"
                >
                  Next: {nextPart.label}
                  <ChevronRight aria-hidden="true" className="size-3" />
                </button>
              )}
              {onBookNow && (
                <button
                  type="button"
                  onClick={onBookNow}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#3a2c24]"
                >
                  Book now
                  <ChevronRight aria-hidden="true" className="size-3" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
