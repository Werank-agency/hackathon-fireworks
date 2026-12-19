import { experienceIdsOf, roomOf } from "@/lib/journey-engine";
import { formatDateRange } from "@/lib/dates";
import type {
  BookingItem,
  BookingTicket,
} from "@/lib/booking-types";
import type {
  JourneyOption,
  JourneyPart,
  JourneyPlan,
} from "@/lib/journey-types";

function chosenOptions(plan: JourneyPlan, part: JourneyPart): JourneyOption[] {
  if (part.key === "experience") {
    return experienceIdsOf(plan.selections)
      .map((id) => part.options.find((option) => option.id === id))
      .filter((option): option is JourneyOption => Boolean(option));
  }
  const option = part.options.find((item) => item.id === plan.selections[part.key]);
  return option ? [option] : [];
}

function stayPrice(plan: JourneyPlan, option: JourneyOption): number {
  return roomOf(option, plan.selections.stayRoom)?.price ?? option.price;
}

export function snapshotBookingItems(plan: JourneyPlan): BookingItem[] {
  const items: BookingItem[] = [];
  for (const part of plan.parts) {
    for (const option of chosenOptions(plan, part)) {
      const room = part.key === "stay" ? roomOf(option, plan.selections.stayRoom) : undefined;
      items.push({
        part: part.key,
        optionId: option.id,
        name: option.name,
        detail: option.detail,
        price: part.key === "stay" ? stayPrice(plan, option) : option.price,
        provider: option.provider,
        roomName: room?.name,
        roomBoard: room?.board,
        category: option.category,
      });
    }
  }
  return items;
}

export function bookingTotal(items: BookingItem[]): number {
  return items.reduce((sum, item) => sum + item.price, 0);
}

function ticketCode(base: string, index: number): string {
  return `${base}-${String(index + 1).padStart(2, "0")}`;
}

export function buildBookingTickets(params: {
  plan: JourneyPlan;
  items: BookingItem[];
  confirmationCode: string;
  passenger: string;
}): BookingTicket[] {
  const dateLabel =
    params.plan.checkIn && params.plan.checkOut
      ? formatDateRange(params.plan.checkIn, params.plan.checkOut)
      : `${params.plan.nights} nights`;

  return params.items.map((item, index) => {
    const confirmationCode = ticketCode(params.confirmationCode, index);
    if (item.part === "flight") {
      return {
        id: `ticket-${item.optionId}`,
        kind: "flight",
        title: item.name,
        subtitle: `${params.plan.origin} → ${params.plan.city}`,
        confirmationCode,
        passenger: params.passenger,
        dateLabel,
        details: [item.detail, "Demo boarding pass · hackathon booking"].filter(Boolean),
      };
    }
    if (item.part === "stay") {
      return {
        id: `ticket-${item.optionId}`,
        kind: "stay",
        title: item.name,
        subtitle: item.roomName
          ? `${item.roomName}${item.roomBoard ? ` · ${item.roomBoard}` : ""}`
          : item.detail,
        confirmationCode,
        passenger: params.passenger,
        dateLabel: `${params.plan.nights} night${params.plan.nights === 1 ? "" : "s"} · ${dateLabel}`,
        details: [item.detail, "Stay voucher · check in with this code"],
      };
    }
    if (item.part === "transport") {
      return {
        id: `ticket-${item.optionId}`,
        kind: "transport",
        title: item.name,
        subtitle: item.category === "car-hire" ? "Car hire voucher" : "Transfer voucher",
        confirmationCode,
        passenger: params.passenger,
        dateLabel,
        details: [item.detail, "Show this voucher at pickup"],
      };
    }
    return {
      id: `ticket-${item.optionId}`,
      kind: "experience",
      title: item.name,
      subtitle: item.detail,
      confirmationCode,
      passenger: params.passenger,
      dateLabel,
      details: ["Experience ticket · present on arrival"],
    };
  });
}

export function makeConfirmationCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let body = "";
  for (let i = 0; i < 6; i += 1) {
    body += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `DBL-${body}`;
}
