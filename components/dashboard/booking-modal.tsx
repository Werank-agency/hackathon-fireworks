"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BedDouble,
  Bus,
  CalendarDays,
  Check,
  CreditCard,
  LoaderCircle,
  MapPin,
  Plane,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import type {
  BookingSummary,
} from "@/lib/booking-types";
import { experienceIdsOf, roomOf } from "@/lib/journey-engine";
import type {
  DashboardUser,
  JourneyOption,
  JourneyPart,
  JourneyPartKey,
  JourneyPlan,
} from "@/lib/journey-types";
import { providerById, type Provider } from "@/lib/providers";
import { ProviderMark } from "@/components/dashboard/provider-mark";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const PART_META: Record<JourneyPartKey, { label: string; icon: typeof Plane }> = {
  flight: { label: "Flight", icon: Plane },
  transport: { label: "Transportation", icon: Bus },
  stay: { label: "Stay", icon: BedDouble },
  experience: { label: "Experiences", icon: Ticket },
};

const DEMO_CARD = {
  number: "4242 4242 4242 4242",
  expiry: "12/29",
  cvc: "424",
};

type CheckoutStep = "review" | "payment" | "processing" | "confirmed";

type PaymentFields = {
  name: string;
  email: string;
  number: string;
  expiry: string;
  cvc: string;
};

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`;
}

function optionPrice(plan: JourneyPlan, part: JourneyPart, option: JourneyOption) {
  if (part.key === "stay") {
    return roomOf(option, plan.selections.stayRoom)?.price ?? option.price;
  }
  return option.price;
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

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

async function typeInto(
  value: string,
  apply: (next: string) => void,
  signal: { cancelled: boolean },
) {
  apply("");
  for (let i = 1; i <= value.length; i += 1) {
    if (signal.cancelled) return;
    apply(value.slice(0, i));
    await new Promise((resolve) => window.setTimeout(resolve, 28));
  }
}

export function BookingModal({
  plan,
  user,
  journeyId,
  onClose,
  onBooked,
  onViewTickets,
}: {
  plan: JourneyPlan;
  user: DashboardUser;
  journeyId?: string | null;
  onClose: () => void;
  onBooked: (booking: BookingSummary) => void;
  onViewTickets: (booking: BookingSummary) => void;
}) {
  const [step, setStep] = useState<CheckoutStep>("review");
  const [fields, setFields] = useState<PaymentFields>({
    name: "",
    email: "",
    number: "",
    expiry: "",
    cvc: "",
  });
  const [filling, setFilling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingSummary | null>(null);
  const fillSignalRef = useRef({ cancelled: false });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && step !== "processing") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, step]);

  useEffect(() => {
    return () => {
      fillSignalRef.current.cancelled = true;
    };
  }, []);

  const groups = useMemo(
    () =>
      plan.parts.map((part) => {
        const options = chosenOptions(plan, part);
        const providers = providersForChosen(part, options);
        const subtotal = options.reduce(
          (sum, option) => sum + optionPrice(plan, part, option),
          0,
        );
        return { part, options, providers, subtotal };
      }),
    [plan],
  );

  const tripTotal = groups.reduce((sum, group) => sum + group.subtotal, 0) || plan.total;
  const left = plan.budget - tripTotal;
  const itemCount = groups.reduce((sum, g) => sum + g.options.length, 0);
  const providerCount = new Set(
    groups.flatMap((g) => g.providers.map((p) => p.id)),
  ).size;

  const cancelFill = () => {
    fillSignalRef.current.cancelled = true;
    setFilling(false);
  };

  const updateField = (key: keyof PaymentFields, value: string) => {
    cancelFill();
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const startPayment = () => {
    setError(null);
    setStep("payment");
    const target: PaymentFields = {
      name: user.name,
      email: user.email,
      number: DEMO_CARD.number,
      expiry: DEMO_CARD.expiry,
      cvc: DEMO_CARD.cvc,
    };
    if (prefersReducedMotion()) {
      setFields(target);
      return;
    }
    fillSignalRef.current.cancelled = true;
    const signal = { cancelled: false };
    fillSignalRef.current = signal;
    setFilling(true);
    void (async () => {
      await typeInto(target.name, (name) => setFields((prev) => ({ ...prev, name })), signal);
      await typeInto(target.email, (email) => setFields((prev) => ({ ...prev, email })), signal);
      await typeInto(target.number, (number) => setFields((prev) => ({ ...prev, number })), signal);
      await typeInto(target.expiry, (expiry) => setFields((prev) => ({ ...prev, expiry })), signal);
      await typeInto(target.cvc, (cvc) => setFields((prev) => ({ ...prev, cvc })), signal);
      if (!signal.cancelled) setFilling(false);
    })();
  };

  const pay = async () => {
    const digits = fields.number.replace(/\D/g, "");
    if (fields.name.trim().length < 2 || !fields.email.includes("@") || digits.length < 12) {
      setError("Check the card details and try again.");
      return;
    }
    setError(null);
    setStep("processing");
    const started = Date.now();
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          journeyId: journeyId ?? "",
          plan,
          cardLast4: digits.slice(-4),
          passengerName: fields.name.trim(),
        }),
      });
      const wait = Math.max(0, 2600 - (Date.now() - started));
      await new Promise((resolve) => window.setTimeout(resolve, wait));
      if (!response.ok) throw new Error("Could not confirm booking");
      const data = (await response.json()) as { booking: BookingSummary };
      setBooking(data.booking);
      onBooked(data.booking);
      setStep("confirmed");
    } catch {
      setStep("payment");
      setError("The demo payment could not be saved. Please try again.");
    }
  };

  const payReady =
    !filling &&
    fields.name.trim().length >= 2 &&
    fields.email.includes("@") &&
    fields.number.replace(/\D/g, "").length >= 12 &&
    fields.expiry.trim().length >= 4 &&
    fields.cvc.trim().length >= 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && step !== "processing") onClose();
      }}
    >
      <div className="modal-in flex max-h-[94svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white text-ink shadow-[0_30px_80px_-30px_rgb(30_22_17/0.45)] sm:max-h-[90svh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
              <Sparkles aria-hidden="true" className="size-3" />
              {step === "review"
                ? "Review & book"
                : step === "payment"
                  ? "Demo payment"
                  : step === "processing"
                    ? "Processing"
                    : "Confirmed"}
            </p>
            <h2
              id="booking-title"
              className="mt-1 truncate font-display text-2xl font-semibold tracking-tight sm:text-[1.65rem]"
            >
              {step === "confirmed"
                ? "Your booking is confirmed"
                : `${plan.origin} → ${plan.city}`}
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
            disabled={step === "processing"}
            aria-label="Close"
            className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-cream hover:text-ink disabled:opacity-40"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {step === "review" && (
          <>
            <div className="grid grid-cols-3 divide-x divide-line border-b border-line bg-cream/50">
              <div className="px-5 py-3 sm:px-7">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                  Whole trip
                </p>
                <p className="mt-0.5 font-price text-2xl font-semibold text-ink tabular-nums">
                  {money(tripTotal)}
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
                          {money(
                            options.reduce(
                              (sum, option) => sum + optionPrice(plan, part, option),
                              0,
                            ),
                          )}
                        </span>
                      </div>

                      <div className="divide-y divide-line bg-white">
                        {options.map((option) => {
                          const provider = option.provider
                            ? providerById(option.provider)
                            : null;
                          const room =
                            part.key === "stay"
                              ? roomOf(option, plan.selections.stayRoom)
                              : undefined;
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
                                  {room
                                    ? `${room.name} · ${room.board}`
                                    : option.detail}
                                </p>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1.5">
                                <span className="font-price text-sm font-semibold text-ink tabular-nums">
                                  {money(optionPrice(plan, part, option))}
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
                onClick={startPayment}
                className="focus-ring mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-lagoon text-sm font-semibold text-white transition-colors hover:bg-lagoon-deep"
              >
                Continue to payment
                <span className="rounded-full bg-white/20 px-2 py-0.5 font-price text-[11px] tabular-nums">
                  {money(tripTotal)}
                </span>
              </button>
              <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-3">
                Hackathon demo: live provider APIs are not connected, so payment
                is simulated and the booking is still confirmed.
              </p>
            </div>
          </>
        )}

        {step === "payment" && (
          <>
            <ScrollArea
              className="min-h-0 flex-1"
              viewportClassName="px-5 py-5 sm:px-7"
            >
              <div className="rounded-2xl border border-line bg-cream/50 p-4">
                <p className="text-xs leading-relaxed text-ink-2">
                  No real charge is made. Card details are prefilled for the
                  hackathon demo and only the last four digits are saved.
                </p>
              </div>
              <div className="mt-4 grid gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-ink-3">Name on card</span>
                  <input
                    value={fields.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    className="pay-field focus-ring mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink outline-none focus:border-lagoon/50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-ink-3">Billing email</span>
                  <input
                    value={fields.email}
                    onChange={(event) => updateField("email", event.target.value)}
                    className="pay-field focus-ring mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink outline-none focus:border-lagoon/50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-ink-3">Card number</span>
                  <div className="relative mt-1">
                    <CreditCard
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
                    />
                    <input
                      value={fields.number}
                      inputMode="numeric"
                      onChange={(event) => updateField("number", event.target.value)}
                      className="pay-field focus-ring h-11 w-full rounded-xl border border-line bg-white pr-3 pl-10 font-price text-sm font-semibold tracking-[0.08em] text-ink outline-none focus:border-lagoon/50"
                    />
                  </div>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-ink-3">Expiry</span>
                    <input
                      value={fields.expiry}
                      onChange={(event) => updateField("expiry", event.target.value)}
                      className="pay-field focus-ring mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 font-price text-sm font-semibold text-ink outline-none focus:border-lagoon/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-ink-3">CVC</span>
                    <input
                      value={fields.cvc}
                      onChange={(event) => updateField("cvc", event.target.value)}
                      className="pay-field focus-ring mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 font-price text-sm font-semibold text-ink outline-none focus:border-lagoon/50"
                    />
                  </label>
                </div>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-xs text-lagoon-deep">
                  {error}
                </p>
              )}
            </ScrollArea>
            <div className="border-t border-line bg-cream/60 px-5 py-4 sm:px-7">
              <button
                type="button"
                onClick={() => void pay()}
                disabled={!payReady}
                className="focus-ring flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-lagoon text-sm font-semibold text-white transition-colors hover:bg-lagoon-deep disabled:opacity-50"
              >
                Pay {money(tripTotal)}
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelFill();
                  setStep("review");
                }}
                className="focus-ring mt-2 w-full text-center text-xs font-semibold text-ink-3 hover:text-ink"
              >
                Back to review
              </button>
            </div>
          </>
        )}

        {step === "processing" && (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-4 px-6 py-12">
            <span className="pay-processing grid size-16 place-items-center rounded-full bg-clay text-lagoon-deep">
              <LoaderCircle aria-hidden="true" className="size-7 animate-spin" />
            </span>
            <div className="text-center">
              <p className="font-display text-xl font-semibold text-ink">
                Confirming your payment
              </p>
              <p className="mt-1 text-sm text-ink-3">
                Demo transaction in progress — this only takes a moment.
              </p>
            </div>
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-cream">
              <span className="pay-progress block h-full rounded-full bg-lagoon" />
            </div>
          </div>
        )}

        {step === "confirmed" && booking && (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-4 px-6 py-10">
            <span className="confirm-check grid size-16 place-items-center rounded-full bg-lagoon text-white">
              <Check aria-hidden="true" className="size-8" />
            </span>
            <div className="text-center">
              <p className="font-display text-2xl font-semibold text-ink">
                Booking confirmed
              </p>
              <p className="mt-1 text-sm text-ink-3">
                {plan.origin} → {plan.city} · {money(booking.total)}
              </p>
              <p className="mt-3 inline-flex rounded-full bg-ink px-3 py-1 font-mono text-xs font-semibold tracking-[0.12em] text-white">
                {booking.confirmationCode}
              </p>
              <p className="mt-3 text-xs text-ink-3">
                Tickets are saved on your bookings page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onViewTickets(booking)}
              className="focus-ring mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-800"
            >
              View tickets
            </button>
            <Link
              href="/dashboard/bookings"
              className="focus-ring text-xs font-semibold text-lagoon-deep hover:underline"
            >
              See all bookings
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
