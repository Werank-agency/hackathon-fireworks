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
  | "eventbrite"
  | "hotelbeds"
  | "duffel";

export type Provider = {
  id: ProviderId;
  name: string;
  color: string;
  mark: string;
  kind: "plane" | "car" | "stay" | "ticket";
};

/**
 * Marketplace partners shown on option cards. Most are illustrative comparison
 * sources; `hotelbeds` is a live integration (stays, transfers, car hire and
 * experiences via the Hotelbeds APItude evaluation API).
 */
export const PROVIDERS: Record<ProviderId, Provider> = {
  skyscanner: { id: "skyscanner", name: "Skyscanner", color: "#33454d", mark: "S", kind: "plane" },
  "google-flights": { id: "google-flights", name: "Google Flights", color: "#465a63", mark: "G", kind: "plane" },
  kayak: { id: "kayak", name: "Kayak", color: "#5e747d", mark: "K", kind: "plane" },
  uber: { id: "uber", name: "Uber", color: "#0b161c", mark: "U", kind: "car" },
  bolt: { id: "bolt", name: "Bolt", color: "#22323a", mark: "B", kind: "car" },
  freenow: { id: "freenow", name: "FreeNow", color: "#14222a", mark: "F", kind: "car" },
  booking: { id: "booking", name: "Booking.com", color: "#33454d", mark: "B", kind: "stay" },
  airbnb: { id: "airbnb", name: "Airbnb", color: "#465a63", mark: "A", kind: "stay" },
  hotels: { id: "hotels", name: "Hotels.com", color: "#5e747d", mark: "H", kind: "stay" },
  expedia: { id: "expedia", name: "Expedia", color: "#22323a", mark: "E", kind: "stay" },
  getyourguide: { id: "getyourguide", name: "GetYourGuide", color: "#33454d", mark: "G", kind: "ticket" },
  viator: { id: "viator", name: "Viator", color: "#465a63", mark: "V", kind: "ticket" },
  eventbrite: { id: "eventbrite", name: "Eventbrite", color: "#5e747d", mark: "E", kind: "ticket" },
  hotelbeds: { id: "hotelbeds", name: "Hotelbeds", color: "#0b7e6c", mark: "H", kind: "stay" },
  duffel: { id: "duffel", name: "Duffel", color: "#0b161c", mark: "D", kind: "plane" },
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
