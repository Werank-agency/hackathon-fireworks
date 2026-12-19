import type { JourneyPartKey } from "@/lib/journey-types";

export type BookingItem = {
  part: JourneyPartKey;
  optionId: string;
  name: string;
  detail: string;
  price: number;
  provider?: string;
  roomName?: string;
  roomBoard?: string;
  category?: "transfer" | "car-hire";
};

export type BookingTicket = {
  id: string;
  kind: JourneyPartKey;
  title: string;
  subtitle: string;
  confirmationCode: string;
  passenger: string;
  dateLabel: string;
  details: string[];
};

export type BookingSummary = {
  id: string;
  journeyId: string;
  title: string;
  origin: string;
  city: string;
  country: string;
  nights: number;
  checkIn: string;
  checkOut: string;
  total: number;
  status: string;
  confirmationCode: string;
  cardLast4: string;
  items: BookingItem[];
  tickets: BookingTicket[];
  created: string;
};
