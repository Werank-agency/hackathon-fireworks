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
  /** How the card image should fill its frame (default "cover"; logos use "contain"). */
  imageFit?: "cover" | "contain";
  /** Extra metadata shown on cards (rating, duration, stops…) */
  meta?: string[];
  /** Where the option came from: live inventory or the illustrative fallback. */
  source?: "live" | "illustrative";
  /** Hotel code for a live stay (used to route transfers to the hotel). */
  hotelCode?: string;
  /** Rate key for live availability (used for later booking). */
  rateKey?: string;
  /** Multiple rate keys when an option is a pair (e.g. transfer ARRIVAL + DEPARTURE). */
  rateKeys?: string[];
  rateType?: string;
  /** Original currency + amount before demo USD conversion. */
  currency?: string;
  originalPrice?: number;
  /** Transportation sub-type for live options. */
  category?: "transfer" | "car-hire";
  /** Longer description from the provider (hotel blurb, activity summary, transfer notes). */
  description?: string;
  /** Gallery of image URLs (primary image is also stored in `image`). */
  images?: string[];
  /** Structured facts shown in the details view, e.g. { label: "Luggage", value: "2 bags" }. */
  facts?: Array<{ label: string; value: string }>;
  /** What is included (experiences / transfers). */
  included?: string[];
  /** What is not included (experiences). */
  excluded?: string[];
  /** Bullet highlights from the provider (experiences). */
  highlights?: string[];
  /** Supplier / operator name when provided. */
  supplier?: string;
  /** Cancellation summary, e.g. "Free cancellation" or "Non-refundable". */
  cancellation?: string;
  /** Bookable room + rate combinations for a live stay (each with its own price/rateKey). */
  rooms?: RoomOffer[];
  /** Id of the currently applied room-rate in `rooms` (its price drives the option price). */
  selectedRoomId?: string;
  /** Structured round-trip flight itinerary (outbound + return legs) for the timeline illustration. */
  flightLegs?: FlightLeg[];
  /** Street address / zone label for a stay (or pickup point for transport). */
  address?: string;
  /** Geographic coordinates for a stay (used for the minimap and transfer routing). */
  coords?: { lat: number; lng: number };
  /** Structured transfer itinerary for routed airport transfers (home ↔ airport, airport ↔ hotel). */
  transferLegs?: TransferLeg[];
};

/** One leg of a routed airport transfer (e.g. home → departure airport). */
export type TransferLeg = {
  direction: "outbound" | "return";
  /** Short route label, e.g. "Home → LHR" or "LIS → Hotel Britania". */
  route: string;
  from: string;
  to: string;
  /** Local pickup/arrival date-time, e.g. "2027-01-17T08:15:00". */
  dateTime: string;
  service: string;
  vehicle?: string;
  price: number;
  currency: string;
  rateKey?: string;
};

/** One flight segment (a single take-off → landing leg). */
export type FlightSegment = {
  fromCode: string;
  fromCity?: string;
  fromName?: string;
  toCode: string;
  toCity?: string;
  toName?: string;
  /** Local departure time as ISO string without timezone, e.g. "2027-01-16T07:15:00". */
  departAt: string;
  /** Local arrival time as ISO string without timezone. */
  arriveAt: string;
  durationMinutes?: number;
  carrier?: string;
  carrierCode?: string;
  flightNumber?: string;
};

/** Outbound or return journey, with one or more segments (connections). */
export type FlightLeg = {
  direction: "outbound" | "return";
  /** Local date of departure, e.g. "2027-01-16". */
  date: string;
  durationMinutes: number;
  segments: FlightSegment[];
};

/** A bookable room + rate combination for a live hotel stay. */
export type RoomOffer = {
  id: string;
  /** Room code, e.g. "DBL.ST". */
  roomCode?: string;
  /** Display name, e.g. "Double Standard". */
  name: string;
  board: string;
  boardCode?: string;
  cancellation: string;
  /** Whole-stay USD price (converted at the demo rate). */
  price: number;
  originalPrice: number;
  currency: string;
  rateKey: string;
  rateType?: string;
  maxAdults?: number;
  maxChildren?: number;
  maxPax?: number;
  description?: string;
  features?: string[];
  images?: string[];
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
  /** Selected room-rate id within the chosen stay option. */
  stayRoom?: string;
  /** Primary (first) experience — kept in sync with `experiences[0]`. */
  experience: string;
  /** All selected experiences. Travellers can add several when the budget allows. */
  experiences?: string[];
};

export type HomeLocation = {
  label: string;
  address?: string;
  lat?: number;
  lng?: number;
};

export type JourneyPreferences = {
  origin?: string;
  /** Traveller's home pickup point (label + street address + coordinates). */
  homeLocation?: HomeLocation;
  stayFeatures?: string[];
  experienceInterests?: string[];
  transportPickup?: string;
  transportDropoff?: string;
  transportMode?: "taxi" | "transit" | "transfer" | "car-hire";
  /** ISO check-in date the plan was priced for. */
  checkIn?: string;
  /** Adults the live prices were searched for. */
  adults?: number;
  /** Children the live prices were searched for. */
  children?: number;
  flightPreference?: "cheapest" | "direct" | "checked-bag" | "flexible";
  notes?: string[];
};

/** Live inventory snapshot for a destination + dates. */
export type LiveInventory = {
  flights?: JourneyOption[] | null;
  stays: JourneyOption[] | null;
  experiences: JourneyOption[] | null;
  transports: JourneyOption[] | null;
  carHire: JourneyOption[] | null;
  failures?: string[];
  fetchedAt?: string;
};

export type JourneyLiveStatus = {
  flights?: boolean;
  stays: boolean;
  experiences: boolean;
  transportation: boolean;
  carHire: boolean;
  notes?: string[];
};

export type JourneyPlan = {
  origin: string;
  country: string;
  city: string;
  nights: number;
  budget: number;
  /** ISO check-in / check-out dates (optional on plans saved before live dates). */
  checkIn?: string;
  checkOut?: string;
  summary: string;
  parts: JourneyPart[];
  selections: JourneySelections;
  preferences: JourneyPreferences;
  total: number;
  /** Which parts are backed by live availability. */
  live?: JourneyLiveStatus;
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
