import type { JourneyPartKey } from "@/lib/journey-types";

export type ProviderId =
  | "skyscanner"
  | "google-flights"
  | "kayak"
  | "uber"
  | "bolt"
  | "freenow"
  | "booking"
  | "airbnb"
  | "hotels"
  | "expedia"
  | "getyourguide"
  | "viator"
  | "eventbrite";

export type Provider = {
  id: ProviderId;
  name: string;
  color: string;
  mark: string;
  kind: "plane" | "car" | "stay" | "ticket";
};

/**
 * Illustrative marketplace partners used to show where each part of the trip
 * is being compared. These are sample sources, not live integrations.
 */
export const PROVIDERS: Record<ProviderId, Provider> = {
  skyscanner: { id: "skyscanner", name: "Skyscanner", color: "#0770e3", mark: "S", kind: "plane" },
  "google-flights": { id: "google-flights", name: "Google Flights", color: "#4285f4", mark: "G", kind: "plane" },
  kayak: { id: "kayak", name: "Kayak", color: "#ff690f", mark: "K", kind: "plane" },
  uber: { id: "uber", name: "Uber", color: "#111111", mark: "U", kind: "car" },
  bolt: { id: "bolt", name: "Bolt", color: "#2f9e6a", mark: "B", kind: "car" },
  freenow: { id: "freenow", name: "FreeNow", color: "#e6007e", mark: "F", kind: "car" },
  booking: { id: "booking", name: "Booking.com", color: "#003580", mark: "B", kind: "stay" },
  airbnb: { id: "airbnb", name: "Airbnb", color: "#ff5a5f", mark: "A", kind: "stay" },
  hotels: { id: "hotels", name: "Hotels.com", color: "#c0392b", mark: "H", kind: "stay" },
  expedia: { id: "expedia", name: "Expedia", color: "#1a3f8f", mark: "E", kind: "stay" },
  getyourguide: { id: "getyourguide", name: "GetYourGuide", color: "#ff5533", mark: "G", kind: "ticket" },
  viator: { id: "viator", name: "Viator", color: "#f76b21", mark: "V", kind: "ticket" },
  eventbrite: { id: "eventbrite", name: "Eventbrite", color: "#f05537", mark: "E", kind: "ticket" },
};

export const PART_PROVIDERS: Record<JourneyPartKey, ProviderId[]> = {
  flight: ["skyscanner", "google-flights", "kayak"],
  transport: ["uber", "bolt", "freenow"],
  stay: ["booking", "airbnb", "hotels", "expedia"],
  experience: ["getyourguide", "viator", "eventbrite"],
};

export function providersForPart(part: JourneyPartKey): Provider[] {
  return PART_PROVIDERS[part].map((id) => PROVIDERS[id]);
}

export function providerById(id: string): Provider | undefined {
  return PROVIDERS[id as ProviderId];
}

/** Maps an option to the marketplace it was "found on". */
export function providerForOption(
  part: JourneyPartKey,
  index: number,
): Provider {
  const ids = PART_PROVIDERS[part];
  return PROVIDERS[ids[index % ids.length]];
}
