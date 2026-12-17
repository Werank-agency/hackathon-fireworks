import type { UIMessage } from "ai";

export type JourneyPartKey = "flight" | "transport" | "stay" | "experience";

export type JourneyOption = {
  id: string;
  name: string;
  detail: string;
  price: number;
  tag?: string;
  /** Short feature labels, e.g. ["swimming pool"] */
  features?: string[];
  /** Pickup / drop-off detail for transport options */
  location?: string;
  /** Illustrative marketplace this option was "found on" */
  provider?: string;
  /** Optional photo for the option card */
  image?: string;
  /** Extra metadata shown on cards (rating, duration, stops…) */
  meta?: string[];
};

export type JourneyPart = {
  key: JourneyPartKey;
  label: string;
  options: JourneyOption[];
};

export type JourneySelections = {
  flight: string;
  transport: string;
  stay: string;
  /** Primary (first) experience — kept in sync with `experiences[0]`. */
  experience: string;
  /** All selected experiences. Travellers can add several when the budget allows. */
  experiences?: string[];
};

export type JourneyPreferences = {
  origin?: string;
  stayFeatures?: string[];
  experienceInterests?: string[];
  transportPickup?: string;
  transportDropoff?: string;
  transportMode?: "taxi" | "transit" | "transfer";
  flightPreference?: "cheapest" | "direct" | "checked-bag" | "flexible";
  notes?: string[];
};

export type JourneyPlan = {
  origin: string;
  country: string;
  city: string;
  nights: number;
  budget: number;
  summary: string;
  parts: JourneyPart[];
  selections: JourneySelections;
  preferences: JourneyPreferences;
  total: number;
  updatedAt: string;
};

export type JourneyStep = {
  id: string;
  label: string;
  detail?: string;
  status: "active" | "done";
  meta?: string;
  /** Part this step is searching, used to show marketplace logos */
  part?: JourneyPartKey;
  /** How many marketplace sites were scanned for this step */
  sites?: number;
};

/** Custom data parts streamed alongside the assistant message. */
export type JourneyData = {
  step: JourneyStep;
  plan: { plan: JourneyPlan | null };
};

export type JourneyUIMessage = UIMessage<never, JourneyData>;

export type JourneySummary = {
  id: string;
  title: string;
  origin: string;
  country: string;
  city: string;
  nights: number;
  budget: number;
  status: string;
  plan: JourneyPlan | null;
  messages: JourneyUIMessage[];
  lastMessage: string;
  updated: string;
};

export type DashboardUser = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
};
