"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  ArrowUp,
  Check,
  Compass,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/auth/brand-logo";
import {
  CreateJourneyModal,
  type NewJourneyDraft,
} from "@/components/dashboard/create-journey-modal";
import { JourneyPlanPanel } from "@/components/dashboard/journey-plan-panel";
import { BookingModal } from "@/components/dashboard/booking-modal";
import {
  TripOptionsBoard,
  type PendingPick,
  type PickAction,
} from "@/components/dashboard/option-cards";
import { ProviderMark } from "@/components/dashboard/provider-mark";
import { useJourneysRealtime } from "@/components/dashboard/use-journeys-realtime";
import { sortJourneys } from "@/lib/journey-record";
import { providersForPart } from "@/lib/providers";
import { applyChanges, experienceIdsOf, findCityMention } from "@/lib/journey-engine";
import type {
  DashboardUser,
  JourneyPartKey,
  JourneyPlan,
  JourneyStep,
  JourneySummary,
  JourneyUIMessage,
} from "@/lib/journey-types";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  { country: "Portugal", city: "Lisbon", budget: 750, nights: 5 },
  { country: "Spain", city: "Barcelona", budget: 900, nights: 4 },
  { country: "Japan", city: "Tokyo", budget: 2500, nights: 7 },
];

const THINKING_PHRASES = [
  "Thinking",
  "Comparing fares",
  "Checking neighbourhoods",
  "Weighing the options",
];

function getGreeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function useGreeting() {
  return useSyncExternalStore(
    () => () => {},
    () => getGreeting(new Date().getHours()),
    () => "Hello",
  );
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "traveller";
}

function messageText(message: JourneyUIMessage) {
  return message.parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function planLabel(plan: JourneyPlan | null, fallback: string) {
  if (!plan) return fallback;
  return `${plan.origin} → ${plan.city}`;
}

export function ChatWorkspace({
  user,
  initialJourneys,
}: {
  user: DashboardUser;
  initialJourneys: JourneySummary[];
}) {
  const [journeys, setJourneys] = useState<JourneySummary[]>(initialJourneys);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [plan, setPlan] = useState<JourneyPlan | null>(null);
  const [steps, setSteps] = useState<JourneyStep[]>([]);
  const [activePart, setActivePart] = useState<JourneyPartKey>("flight");
  const [pendingPick, setPendingPick] = useState<PendingPick>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [input, setInput] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);

  const activeIdRef = useRef<string | null>(null);
  const planRef = useRef<JourneyPlan | null>(null);
  const pendingPlanRef = useRef<JourneyPlan | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const autoSentRef = useRef<string | null>(null);
  const pendingPromptRef = useRef<{ journeyId: string; text: string } | null>(
    null,
  );

  const busyRef = useRef(false);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);

  const activeJourney = useMemo(
    () => journeys.find((j) => j.id === activeId) ?? null,
    [journeys, activeId],
  );
  const activeJourneyRef = useRef<JourneySummary | null>(null);
  useEffect(() => {
    activeJourneyRef.current = activeJourney;
  }, [activeJourney]);

  const transport = useMemo(
    () => new DefaultChatTransport<JourneyUIMessage>({ api: "/api/chat" }),
    [],
  );

  const { messages, sendMessage, status, stop, error, clearError, setMessages } =
    useChat<JourneyUIMessage>({
      transport,
      onData: (dataPart) => {
        if (dataPart.type === "data-step") {
          const step = dataPart.data;
          setSteps((prev) => {
            const next = prev.filter((s) => s.id !== step.id);
            next.push(step);
            return next;
          });
        }
        if (dataPart.type === "data-plan" && dataPart.data.plan) {
          const nextPlan = dataPart.data.plan;
          pendingPlanRef.current = nextPlan;
          setPlan(nextPlan);
        }
      },
      onFinish: ({ messages: allMessages }) => {
        const id = activeIdRef.current;
        const nextPlan = pendingPlanRef.current;
        pendingPlanRef.current = null;
        setPendingPick(null);
        if (!id) return;
        // The server persists the finished turn itself; this just keeps the
        // sidebar list instant while the realtime event catches up.
        setJourneys((prev) =>
          sortJourneys(
            prev.map((j) =>
              j.id === id
                ? {
                    ...j,
                    title: nextPlan ? planLabel(nextPlan, j.title) : j.title,
                    origin: nextPlan?.origin ?? j.origin,
                    country: nextPlan?.country ?? j.country,
                    city: nextPlan?.city ?? j.city,
                    nights: nextPlan?.nights ?? j.nights,
                    budget: nextPlan?.budget ?? j.budget,
                    plan: nextPlan ?? j.plan,
                    status: nextPlan ? "planned" : j.status,
                    messages: allMessages,
                    updated: new Date().toISOString(),
                  }
                : j,
            ),
          ),
        );
      },
      onError: () => {
        setPendingPick(null);
        setSteps((prev) =>
          prev.map((s) => (s.status === "active" ? { ...s, status: "done" } : s)),
        );
      },
    });

  const busy = status === "submitted" || status === "streaming";
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // Keep the sidebar in sync with the database in real time (other tabs,
  // server-side persistence finishing, etc.).
  useJourneysRealtime({
    enabled: true,
    onEvent: ({ action, journey }) => {
      if (action === "delete") {
        setJourneys((prev) => prev.filter((j) => j.id !== journey.id));
        if (activeIdRef.current === journey.id) {
          activeIdRef.current = null;
          planRef.current = null;
          setActiveId(null);
          setMessages([]);
          setPlan(null);
          setSteps([]);
          setPendingPick(null);
        }
        return;
      }
      setJourneys((prev) => {
        const exists = prev.some((j) => j.id === journey.id);
        if (!exists) return sortJourneys([journey, ...prev]);
        return sortJourneys(
          prev.map((j) => (j.id === journey.id ? journey : j)),
        );
      });
      // If the active journey was updated while we are idle (e.g. from another
      // tab), adopt the latest saved plan + conversation.
      if (
        journey.id === activeIdRef.current &&
        !busyRef.current &&
        journey.plan &&
        journey.messages &&
        journey.messages.length > 0 &&
        journey.updated !== activeJourneyRef.current?.updated
      ) {
        planRef.current = journey.plan;
        pendingPlanRef.current = null;
        setPlan(journey.plan);
        setMessages(journey.messages);
      }
    },
  });

  const sendText = useCallback(
    (text: string) =>
      sendMessage(
        { text },
        {
          body: {
            journeyId: activeIdRef.current,
            plan: planRef.current,
          },
        },
      ),
    [sendMessage],
  );

  // Auto-start a freshly created journey once the active id has settled.
  useEffect(() => {
    const pending = pendingPromptRef.current;
    if (!pending || busy) return;
    if (pending.journeyId !== activeId) return;
    pendingPromptRef.current = null;
    autoSentRef.current = pending.journeyId;
    void sendText(pending.text);
  }, [activeId, busy, sendText]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, steps, busy, pendingPick]);

  const openJourney = useCallback(
    (journey: JourneySummary) => {
      if (busy) void stop();
      activeIdRef.current = journey.id;
      planRef.current = journey.plan ?? null;
      pendingPlanRef.current = null;
      setActiveId(journey.id);
      setMessages(journey.messages ?? []);
      setPlan(journey.plan ?? null);
      setSteps([]);
      setActivePart("flight");
      setPendingPick(null);
      setSidebarOpen(false);
      setInput("");
      clearError();
    },
    [busy, stop, setMessages, clearError],
  );

  const startNewJourney = useCallback(() => {
    if (busy) void stop();
    activeIdRef.current = null;
    planRef.current = null;
    pendingPlanRef.current = null;
    setActiveId(null);
    setMessages([]);
    setPlan(null);
    setSteps([]);
    setActivePart("flight");
    setPendingPick(null);
    setSidebarOpen(false);
    setInput("");
    clearError();
    setModalOpen(true);
  }, [busy, stop, setMessages, clearError]);

  const createJourney = useCallback(
    async (draft: NewJourneyDraft) => {
      setCreating(true);
      try {
        const response = await fetch("/api/journeys", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: `${draft.origin} → ${draft.city}`,
            origin: draft.origin,
            country: draft.country,
            city: draft.city,
            nights: draft.nights,
            budget: draft.budget,
          }),
        });
        if (!response.ok) throw new Error("Could not create journey");
        const data = (await response.json()) as { journey: JourneySummary };
        const journey = {
          ...data.journey,
          lastMessage: draft.firstMessage,
        };
        activeIdRef.current = journey.id;
        planRef.current = null;
        pendingPlanRef.current = null;
        pendingPromptRef.current = {
          journeyId: journey.id,
          text: draft.firstMessage,
        };
        setJourneys((prev) => [journey, ...prev.filter((j) => j.id !== journey.id)]);
        setActiveId(journey.id);
        setMessages([]);
        setPlan(null);
        setSteps([]);
        setActivePart("flight");
        setPendingPick(null);
        setModalOpen(false);
        setInput("");
        clearError();
      } catch {
        setCreating(false);
        setModalOpen(false);
        return;
      }
      setCreating(false);
    },
    [setMessages, clearError],
  );

  const ensureJourney = useCallback(async (firstMessage: string) => {
    // Typing into the empty state should still create a saved journey record
    // before the first agent turn runs, so every search is persisted.
    if (activeIdRef.current) return activeIdRef.current;
    const destination = findCityMention(firstMessage);
    const budgetMatch = firstMessage.match(/\$\s*([\d,]+)/);
    const nightsMatch = firstMessage.match(/(\d+)\s*nights?/i);
    const budget = budgetMatch
      ? Math.max(150, Number.parseInt(budgetMatch[1].replace(/,/g, ""), 10) || 0)
      : 750;
    const nights = nightsMatch ? Number.parseInt(nightsMatch[1], 10) : 5;
    const originMatch = firstMessage.match(/\bfrom\s+([A-Z][A-Za-z .'-]{1,40}?)(?=\s+to\b|,|\.|$)/i);
    const origin = originMatch?.[1]?.trim() || "London";
    const city = destination?.city ?? "Lisbon";
    const country = destination?.country ?? "Portugal";
    try {
      const response = await fetch("/api/journeys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: `${origin} → ${city}`,
          origin,
          country,
          city,
          nights,
          budget,
        }),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as { journey: JourneySummary };
      activeIdRef.current = data.journey.id;
      setJourneys((prev) => [
        data.journey,
        ...prev.filter((j) => j.id !== data.journey.id),
      ]);
      setActiveId(data.journey.id);
      return data.journey.id;
    } catch {
      return null;
    }
  }, []);

  const send = useCallback(
    (text?: string) => {
      const value = (text ?? input).trim();
      if (!value || busy) return;
      setInput("");
      setSteps([]);
      clearError();
      requestAnimationFrame(() => inputRef.current?.focus());
      if (!activeIdRef.current) {
        // First message typed straight into the empty state — create the
        // journey record first so the agent's turn is saved to PocketBase.
        void (async () => {
          const id = await ensureJourney(value);
          if (!id) {
            clearError();
            return;
          }
          void sendMessage(
            { text: value },
            { body: { journeyId: id, plan: planRef.current } },
          );
        })();
        return;
      }
      void sendText(value);
    },
    [busy, clearError, input, sendText, ensureJourney, sendMessage],
  );

  const amend = useCallback(
    (part: JourneyPartKey, optionId: string, action: PickAction = "select") => {
      const current = planRef.current;
      if (!current || busy) return;
      const partData = current.parts.find((p) => p.key === part);
      if (!partData) return;
      const chosen = partData.options.find((o) => o.id === optionId);
      if (!chosen) return;

      let selectionPatch: Record<string, unknown>;
      let text: string;

      if (part === "experience") {
        const currentIds = experienceIdsOf(current.selections);
        if (action === "remove") {
          if (currentIds.length <= 1) return;
          const nextIds = currentIds.filter((id) => id !== optionId);
          selectionPatch = { experience: nextIds[0], experiences: nextIds };
          text = `Remove the ${chosen.name} experience`;
        } else if (action === "add") {
          if (currentIds.includes(optionId)) return;
          const nextIds = [...currentIds, optionId];
          selectionPatch = { experience: nextIds[0], experiences: nextIds };
          text = `Add the ${chosen.name} experience`;
        } else {
          if (currentIds.length === 1 && currentIds[0] === optionId) return;
          selectionPatch = { experience: optionId, experiences: [optionId] };
          text = `Change the experience to ${chosen.name}`;
        }
      } else {
        if (current.selections[part] === optionId) return;
        selectionPatch = { [part]: optionId };
        text = `Change the ${partData.label.toLowerCase()} to ${chosen.name}`;
      }

      // Optimistically apply the pick so the board responds instantly; the
      // agent re-fits and confirms the total in the same streamed turn.
      const next = applyChanges(current, {
        selections: selectionPatch as Parameters<typeof applyChanges>[1]["selections"],
      });
      planRef.current = next;
      pendingPlanRef.current = next;
      setPlan(next);
      setActivePart(part);
      setPendingPick({ part, optionId });
      setSteps([]);
      clearError();
      void sendText(text);
    },
    [busy, sendText, clearError],
  );

  const renameJourney = useCallback(
    (title: string) => {
      const id = activeIdRef.current;
      if (!id) return;
      const clean = title.trim().slice(0, 60) || "Untitled journey";
      setJourneys((prev) =>
        prev.map((j) => (j.id === id ? { ...j, title: clean } : j)),
      );
      setEditingTitle(false);
      void fetch(`/api/journeys/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: clean }),
      }).catch(() => {});
    },
    [],
  );

  const removeJourney = useCallback(
    (id: string) => {
      setJourneys((prev) => prev.filter((j) => j.id !== id));
      if (activeIdRef.current === id) {
        activeIdRef.current = null;
        planRef.current = null;
        setActiveId(null);
        setMessages([]);
        setPlan(null);
        setSteps([]);
        setPendingPick(null);
        setBookingOpen(false);
      }
      void fetch(`/api/journeys/${id}`, { method: "DELETE" }).catch(() => {});
    },
    [setMessages],
  );

  const hasConversation = messages.length > 0 || busy;
  const activeTitle = activeJourney
    ? activeJourney.title
    : "New journey";
  const lastStep = steps.length ? steps[steps.length - 1] : null;
  const activeResearch = steps.filter((s) => s.status === "active");

  const avatarInitial = firstName(user.name).slice(0, 1).toUpperCase();
  const showAvatar = Boolean(user.avatarUrl) && !avatarFailed;
  const avatarSrc = showAvatar && activeId ? user.avatarUrl : null;

  return (
    <div className="flex h-screen overflow-hidden bg-cream text-ink">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-ink/30 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[17rem] flex-col border-r border-ink/[0.07] bg-white transition-transform duration-200 md:static md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <BrandLogo />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="focus-ring grid size-8 place-items-center rounded-lg text-ink/50 hover:bg-cream md:hidden"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={startNewJourney}
            className="focus-ring inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-ink/10 bg-white text-sm font-semibold text-ink transition-colors hover:border-terracotta/40 hover:bg-clay/50"
          >
            <Plus aria-hidden="true" className="size-4 text-terracotta" />
            New journey
          </button>
        </div>

        <div className="mt-5 flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-2 text-[10px] font-semibold tracking-[0.16em] text-ink/40 uppercase">
            Your journeys
          </p>
          <div className="mt-2 space-y-1">
            {journeys.length === 0 && (
              <p className="px-2 py-4 text-xs leading-relaxed text-ink/45">
                No journeys yet. Start one and your AI planner gets to work.
              </p>
            )}
            {journeys.map((journey) => {
              const active = journey.id === activeId;
              return (
                <div
                  key={journey.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-xl pr-1 transition-colors",
                    active ? "bg-clay/70" : "hover:bg-cream",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => openJourney(journey)}
                    className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left"
                  >
                    <MessageSquare
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 shrink-0",
                        active ? "text-terracotta" : "text-ink/35",
                      )}
                    />
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block truncate text-sm font-medium",
                          active ? "text-ink" : "text-ink/75",
                        )}
                      >
                        {journey.title}
                      </span>
                      <span className="block truncate text-[11px] text-ink/45">
                        {journey.city
                          ? `${journey.city} · $${journey.budget.toLocaleString("en-US")}`
                          : "Planning…"}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeJourney(journey.id)}
                    aria-label={`Delete ${journey.title}`}
                    className="focus-ring grid size-7 shrink-0 place-items-center rounded-lg text-ink/30 opacity-0 transition-all hover:bg-white hover:text-terracotta group-hover:opacity-100"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-ink/[0.07] p-3">
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
            {avatarSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarSrc}
                alt=""
                onError={() => setAvatarFailed(true)}
                className="size-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">
                {avatarInitial}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-ink/45">{user.email}</p>
            </div>
            <a
              href="/auth/logout"
              aria-label="Sign out"
              className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink/45 transition-colors hover:bg-cream hover:text-terracotta-deep"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-ink/[0.07] bg-cream/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="focus-ring grid size-8 place-items-center rounded-lg text-ink/60 hover:bg-white md:hidden"
            >
              <Menu aria-hidden="true" className="size-4" />
            </button>
            {editingTitle ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  renameJourney(titleDraft);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  onBlur={() => renameJourney(titleDraft)}
                  className="h-8 w-52 rounded-lg border border-ink/15 bg-white px-2.5 text-sm font-medium outline-none focus:border-terracotta/50"
                />
              </form>
            ) : (
              <button
                type="button"
                disabled={!activeJourney}
                onClick={() => {
                  if (!activeJourney) return;
                  setTitleDraft(activeJourney.title);
                  setEditingTitle(true);
                }}
                title={activeJourney ? "Rename journey" : undefined}
                className="focus-ring max-w-[14rem] truncate rounded-md text-sm font-semibold text-ink sm:max-w-sm"
              >
                {activeTitle}
              </button>
            )}
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-ink/[0.08] bg-white px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-ink/50 uppercase sm:inline-flex">
            <Sparkles aria-hidden="true" className="size-3 text-terracotta" />
            Fireworks AI
          </span>
        </header>

        <div className="flex min-h-0 flex-1">
          <section className="relative flex min-w-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto">
              {!hasConversation ? (
                <EmptyState
                  name={user.name}
                  onStart={startNewJourney}
                  onSuggestion={(s) => onCreateSuggestion(s, createJourney)}
                />
              ) : (
                <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
                  <div className="space-y-6">
                    {messages.map((message) => (
                      <MessageBubble key={message.id} message={message} />
                    ))}

                    {busy && (
                      <div className="flex gap-3">
                        <AssistantMark />
                        <div className="min-w-0 flex-1">
                          {activeResearch.length === 0 ? (
                            <ThinkingLine />
                          ) : (
                            <div className="space-y-1.5">
                              {steps.map((step) => (
                                <StepRow key={step.id} step={step} />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {plan && messages.length > 0 && (
                      <div className="flex gap-3">
                        <AssistantMark />
                        <div className="min-w-0 flex-1">
                          <TripOptionsBoard
                            plan={plan}
                            activePart={activePart}
                            onActivePart={setActivePart}
                            onAmend={amend}
                            onBookNow={() => setBookingOpen(true)}
                            busy={busy}
                            pendingPick={pendingPick}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <div ref={bottomRef} className="h-4" />
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="shrink-0 border-t border-ink/[0.06] bg-cream/80 px-4 pb-4 pt-3 backdrop-blur-md sm:px-6">
                  <div className="mx-auto w-full max-w-3xl">
                {plan && !busy && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {[
                      "Change my budget to 600",
                      "Other stays with a swimming pool",
                      "Taxi from Oxford Circus",
                      "A more interesting experience",
                    ].map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => send(hint)}
                        className="focus-ring rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[11px] font-medium text-ink/60 transition-colors hover:border-terracotta/40 hover:text-terracotta-deep"
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                )}
                {error && (
                  <p
                    role="alert"
                    className="mb-2 rounded-lg border border-terracotta/25 bg-clay px-3 py-2 text-xs text-terracotta-deep"
                  >
                    Something went wrong while planning. Please try again.
                  </p>
                )}
                {!busy && lastStep && plan && (
                  <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] text-ink/45">
                    <Check aria-hidden="true" className="size-3 text-sage" />
                    {steps.length} steps completed · ${plan.total.toLocaleString("en-US")} total
                  </p>
                )}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    send();
                  }}
                  className="card-shadow flex items-end gap-2 rounded-2xl border border-ink/10 bg-white p-2 focus-within:border-terracotta/40"
                >
                  <label htmlFor="journey-input" className="sr-only">
                    Message your travel planner
                  </label>
                  <textarea
                    id="journey-input"
                    ref={inputRef}
                    rows={1}
                    value={input}
                    onChange={(event) => {
                      setInput(event.target.value);
                      const el = event.currentTarget;
                      el.style.height = "auto";
                      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    placeholder={
                      plan
                        ? "Try “change my budget to 600” or “find other stays with a swimming pool”…"
                        : "Where do you want to go, and what's your budget?"
                    }
                    className="max-h-[140px] min-h-[40px] w-full resize-none bg-transparent px-2.5 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-ink/35"
                  />
                  {busy ? (
                    <button
                      type="button"
                      onClick={() => void stop()}
                      aria-label="Stop generating"
                      className="focus-ring grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-white transition-colors hover:bg-[#3a2c24]"
                    >
                      <Square aria-hidden="true" className="size-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      aria-label="Send message"
                      className="focus-ring grid size-9 shrink-0 place-items-center rounded-xl bg-terracotta text-white transition-colors hover:bg-terracotta-deep disabled:bg-ink/15"
                    >
                      <ArrowUp aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </form>
                <p className="mt-2 text-center text-[10px] text-ink/40">
                  Doable plans the whole trip within your budget. Prices are
                  illustrative while live inventory is connected.
                </p>
              </div>
            </div>
          </section>

          <JourneyPlanPanel
            plan={plan}
            onAmend={amend}
            onBookNow={() => setBookingOpen(true)}
            busy={busy}
          />
        </div>
      </div>

      {modalOpen && (
        <CreateJourneyModal
          onClose={() => setModalOpen(false)}
          onCreate={(draft) => void createJourney(draft)}
          creating={creating}
        />
      )}

      {bookingOpen && plan && (
        <BookingModal plan={plan} onClose={() => setBookingOpen(false)} />
      )}
    </div>
  );
}

function onCreateSuggestion(
  suggestion: { country: string; city: string; budget: number; nights: number },
  createJourney: (draft: NewJourneyDraft) => Promise<void>,
) {
  void createJourney({
    origin: "London",
    country: suggestion.country,
    city: suggestion.city,
    nights: suggestion.nights,
    budget: suggestion.budget,
    firstMessage: `Plan a ${suggestion.nights}-night trip from London to ${suggestion.city}, ${suggestion.country} for $${suggestion.budget.toLocaleString("en-US")}`,
  });
}

function EmptyState({
  name,
  onStart,
  onSuggestion,
}: {
  name: string;
  onStart: () => void;
  onSuggestion: (suggestion: (typeof SUGGESTIONS)[number]) => void;
}) {
  const greeting = useGreeting();
  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col items-center justify-center px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-clay text-terracotta-deep">
        <Compass aria-hidden="true" className="size-6" />
      </span>
      <h1 className="display-tight mt-5 font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold text-ink">
        {greeting}, {firstName(name)}.
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/60 sm:text-base">
        Tell me where you want to go and your whole-trip budget. I&apos;ll scan
        flights, stays, taxis and experiences and build a plan that fits.
      </p>

      <button
        type="button"
        onClick={onStart}
        className="focus-ring mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-deep"
      >
        <Plus aria-hidden="true" className="size-4" />
        New journey
      </button>

      <div className="mt-8 w-full">
        <p className="text-[10px] font-semibold tracking-[0.16em] text-ink/40 uppercase">
          Try a sample
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion.city}
              type="button"
              onClick={() => onSuggestion(suggestion)}
              className="card-shadow focus-ring rounded-xl border border-ink/[0.08] bg-white px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-terracotta/40"
            >
              <span className="block font-display text-base font-semibold text-ink">
                {suggestion.city}
              </span>
              <span className="mt-0.5 block text-[11px] text-ink/50">
                {suggestion.nights} nights · ${suggestion.budget.toLocaleString("en-US")}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function AssistantMark() {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-ink text-white">
      <Sparkles aria-hidden="true" className="size-3.5" />
    </span>
  );
}

function ThinkingLine() {
  const [phrase, setPhrase] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setPhrase((p) => (p + 1) % THINKING_PHRASES.length),
      1400,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex items-center gap-2 py-1 text-sm text-ink/55">
      <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
      <span className="thinking-dots">{THINKING_PHRASES[phrase]}</span>
    </div>
  );
}

function StepRow({ step }: { step: JourneyStep }) {
  const providers = step.part ? providersForPart(step.part) : [];
  return (
    <div className="step-in flex items-start gap-2.5 rounded-xl border border-ink/[0.06] bg-white/70 px-3 py-2.5">
      <span className="mt-0.5 grid size-4 shrink-0 place-items-center">
        {step.status === "active" ? (
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-terracotta" />
        ) : (
          <Check aria-hidden="true" className="size-3.5 text-sage" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn(
              "text-xs font-semibold",
              step.status === "active" ? "text-ink" : "text-ink/70",
            )}
          >
            {step.label}
          </span>
          {providers.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="flex -space-x-1.5">
                {providers.map((p) => (
                  <ProviderMark
                    key={p.id}
                    provider={p}
                    size="xs"
                    className={cn(
                      "ring-2 ring-white transition-opacity",
                      step.status === "active" ? "opacity-100" : "opacity-55",
                    )}
                  />
                ))}
              </span>
              <span className="font-mono text-[10px] text-ink/40">
                {step.sites ?? providers.length} sites
              </span>
            </span>
          )}
        </span>
        {step.detail && (
          <span className="mt-0.5 block text-[11px] leading-snug text-ink/50">
            {step.detail}
          </span>
        )}
      </span>
      {step.meta && (
        <span className="shrink-0 font-mono text-[10px] text-ink/35 tabular-nums">
          {step.meta}
        </span>
      )}
    </div>
  );
}

function MessageBubble({ message }: { message: JourneyUIMessage }) {
  if (message.role === "user") {
    const text = messageText(message);
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm leading-relaxed text-white sm:max-w-[75%]">
          {text}
        </div>
      </div>
    );
  }

  const text = messageText(message);
  const toolParts = message.parts.filter((part) =>
    part.type.startsWith("tool-") || part.type === "dynamic-tool",
  );
  const hasSteps = message.parts.some((part) => part.type === "data-step");

  return (
    <div className="flex gap-3">
      <AssistantMark />
      <div className="min-w-0 flex-1 space-y-2">
        {hasSteps && toolParts.length === 0 && !text && (
          <p className="text-xs text-sm text-ink/50">Working on your journey…</p>
        )}
        {toolParts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {toolParts.map((part, index) => {
              const label =
                part.type === "tool-research_journey"
                  ? "Researched the market"
                  : part.type === "tool-change_part"
                    ? "Updated your picks"
                    : part.type === "tool-change_budget"
                      ? "Changed your budget"
                      : part.type === "tool-change_nights"
                        ? "Changed your nights"
                        : part.type === "tool-change_origin"
                          ? "Updated your departure"
                          : "Checked options";
              const state =
                "state" in part ? (part.state as string) : "input-available";
              const done = state === "output-available";
              const toolCallId =
                "toolCallId" in part ? part.toolCallId : `${part.type}-${index}`;
              return (
                <span
                  key={toolCallId}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                    done
                      ? "border-sage/25 bg-sage-mist text-sage-deep"
                      : "border-ink/10 bg-white text-ink/55",
                  )}
                >
                  {done ? (
                    <Check aria-hidden="true" className="size-3" />
                  ) : (
                    <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />
                  )}
                  {label}
                </span>
              );
            })}
          </div>
        )}
        {text && (
          <div className="text-sm leading-relaxed text-ink/85 whitespace-pre-wrap">
            {text}
          </div>
        )}
      </div>
    </div>
  );
}

