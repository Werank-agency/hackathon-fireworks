import type { PartKey } from "@/lib/trip-options";

export type PlannerPhase = "idle" | "budget" | "searching" | "choosing" | "done";

export type LogEntry = {
  id: string;
  kind: "search" | "pick" | "total";
  part?: PartKey;
  label: string;
  detail?: string;
  meta?: string;
  status: "active" | "done";
};

export type SearchStep = {
  id: string;
  part?: PartKey;
  label: string;
  detail: string;
  meta: string;
  runMs: number;
};

export const SEARCH_STEPS: SearchStep[] = [
  {
    id: "budget",
    label: "Reading your budget",
    detail: "5 nights in Lisbon, flying from London",
    meta: "0.2s",
    runMs: 380,
  },
  {
    id: "flight",
    part: "flight",
    label: "Searching flights",
    detail: "LHR → LIS · 14 fares compared",
    meta: "0.8s",
    runMs: 520,
  },
  {
    id: "transport",
    part: "transport",
    label: "Checking airport transfers",
    detail: "Taxi vs metro vs transfer · 6 options",
    meta: "0.5s",
    runMs: 380,
  },
  {
    id: "stay",
    part: "stay",
    label: "Scanning stays",
    detail: "23 places in Alfama, Baixa, Chiado",
    meta: "1.1s",
    runMs: 620,
  },
  {
    id: "experiences",
    part: "experiences",
    label: "Finding experiences",
    detail: "11 tours, tastings and day trips",
    meta: "0.7s",
    runMs: 450,
  },
];

export const TOTAL_STEP = {
  label: "Adding it up",
  meta: "0.2s",
};

export const DEMO_PICKS: Array<{ part: PartKey; optionId: string }> = [
  { part: "flight", optionId: "flex" },
  { part: "transport", optionId: "taxis" },
  { part: "stay", optionId: "studio" },
  { part: "experiences", optionId: "food" },
];

export const DEMO_PACE = {
  gapMs: 260,
  pickMs: 820,
  afterPickMs: 220,
  totalMs: 420,
};

export const QUICK_PACE = {
  runMs: 130,
  gapMs: 80,
};
