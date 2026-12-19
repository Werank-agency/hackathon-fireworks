import "server-only";

import { gatewayGet } from "@/lib/gateway/client";
import { budgetQueryValue, childrenAgesParam, takeCheapest, takeSpread } from "@/lib/gateway/party";
import { resolveHotelDestinationId } from "@/lib/gateway/places";
import { convertToUsd, formatOriginalAmount } from "@/lib/inventory/currency";
import type { JourneyOption, RoomOffer } from "@/lib/journey-types";

export type HotelSearchParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  childAges?: number[];
  maxBudgetUsd?: number;
  limit?: number;
  /** Sample across the budget instead of only the cheapest rates. */
  spread?: boolean;
};

export type HotelSearchResult =
  | { ok: true; options: JourneyOption[]; cached: boolean }
  | { ok: false; reason: string; message: string };

type HotelOfferRaw = {
  id?: string;
  partnerId?: string;
  partnerName?: string;
  roomName?: string;
  originalRoomName?: string;
  roomType?: string;
  pricePerNight?: number;
  priceTotal?: number;
  priceWithAllTaxesTotal?: number;
  taxesTotal?: number;
  features?: Array<{ title?: string; type?: string; value?: string }>;
  deeplink?: string;
};

type HotelRaw = {
  id?: string;
  name?: string;
  stars?: number;
  starsLabel?: string;
  type?: string;
  location?: {
    description?: string;
    area?: string;
    coordinates?: { latitude?: number; longitude?: number };
  };
  review?: { score?: number; label?: string; count?: number };
  pricePerNight?: number;
  priceTotal?: number;
  taxes?: number;
  images?: string[];
  labels?: string[];
  llmSummary?: { summaryPhrases?: string[] };
  offers?: HotelOfferRaw[];
};

type HotelsSearchData = {
  status?: string;
  count?: number;
  hotels?: HotelRaw[];
  destination?: { id?: string; name?: string; coordinates?: { latitude?: number; longitude?: number } };
};

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}

function offerFeature(offer: HotelOfferRaw, typeIncludes: string): string | undefined {
  const hit = (offer.features ?? []).find((f) =>
    (f.type ?? "").toLowerCase().includes(typeIncludes.toLowerCase()),
  );
  return hit?.title?.trim() || undefined;
}

function boardFromOffer(offer: HotelOfferRaw): string {
  return offerFeature(offer, "MEAL") || offerFeature(offer, "meal") || "Room only";
}

function cancellationFromOffer(offer: HotelOfferRaw): string {
  const title = offerFeature(offer, "CANCELLATION") || offerFeature(offer, "cancellation");
  if (!title) return "See partner terms";
  if (/free/i.test(title)) return "Free cancellation";
  if (/non/i.test(title)) return "Non-refundable";
  return title;
}

function buildRooms(hotel: HotelRaw, currency: string): RoomOffer[] {
  const offers = hotel.offers ?? [];
  const rooms: RoomOffer[] = [];
  const seen = new Set<string>();

  for (const offer of offers) {
    const total = num(offer.priceWithAllTaxesTotal) || num(offer.priceTotal);
    if (total <= 0) continue;
    const name = (offer.roomName || offer.originalRoomName || offer.roomType || "Room").trim();
    const board = boardFromOffer(offer);
    const cancellation = cancellationFromOffer(offer);
    const key = `${name}|${board}|${cancellation}|${Math.round(total)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const converted = convertToUsd(total, currency);
    const featureTitles = (offer.features ?? [])
      .map((f) => f.title?.trim())
      .filter((t): t is string => Boolean(t));

    rooms.push({
      id: `fw-room-${offer.id ?? rooms.length}`,
      roomCode: offer.roomType,
      name,
      board,
      cancellation,
      price: converted.price,
      originalPrice: converted.originalPrice,
      currency: converted.currency,
      rateKey: offer.id || offer.deeplink || `${hotel.id}-${rooms.length}`,
      features: featureTitles.length ? featureTitles.slice(0, 6) : undefined,
      description: offer.partnerName ? `Booked via ${offer.partnerName}` : undefined,
    });
  }

  return rooms.sort((a, b) => a.price - b.price);
}

export async function searchHotels(params: HotelSearchParams): Promise<HotelSearchResult> {
  const destinationId = await resolveHotelDestinationId(params.city, params.country);
  const destination = destinationId || params.city.trim();
  if (!destination) {
    return {
      ok: false,
      reason: "no_results",
      message: `Could not resolve a destination for ${params.city}.`,
    };
  }

  const adults = Math.max(1, params.adults);
  const children = childrenAgesParam(params.children, params.childAges);
  const budget = budgetQueryValue(params.maxBudgetUsd);
  const limit = Math.max(1, Math.min(params.limit ?? 15, 20));
  const spread = params.spread === true;
  const cacheKey = `gw:hotels:v2:${destination}:${params.checkIn}:${params.checkOut}:${adults}:${children ?? 0}:${budget ?? "all"}:${limit}${spread ? ":spread" : ""}`;

  const runSearch = (budgetCap?: number) =>
    gatewayGet<HotelsSearchData>("/hotels/search", {
      query: {
        destination,
        checkin: params.checkIn,
        checkout: params.checkOut,
        adults,
        children,
        rooms: 1,
        cheapest: spread ? undefined : true,
        budget: budgetCap,
        imagesPerHotel: 8,
      },
      cacheKey: budgetCap
        ? cacheKey
        : `gw:hotels:v2:${destination}:${params.checkIn}:${params.checkOut}:${adults}:${children ?? 0}:all:${limit}${spread ? ":spread" : ""}`,
    });

  let result = await runSearch(budget);
  if (result.ok && !(result.data?.hotels?.length) && budget) {
    result = await runSearch(undefined);
  }

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const hotels = result.data?.hotels ?? [];
  if (!hotels.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No hotels found in ${params.city} for those dates.`,
    };
  }

  const currency = "GBP";

  const priced = hotels
    .map((hotel) => {
      const rooms = buildRooms(hotel, currency);
      const fromRooms = rooms[0]?.price ?? 0;
      const fromTotal = convertToUsd(num(hotel.priceTotal), currency).price;
      const price = fromRooms || fromTotal;
      return price > 0 ? { hotel, price, rooms } : null;
    })
    .filter((x): x is { hotel: HotelRaw; price: number; rooms: RoomOffer[] } => Boolean(x));

  if (!priced.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No bookable hotel rates found in ${params.city}.`,
    };
  }

  const pricedRows = priced.map((p) => ({ item: p.hotel, price: p.price }));
  const shortlist = spread
    ? takeSpread(pricedRows, limit, params.maxBudgetUsd)
    : takeCheapest(pricedRows, limit, params.maxBudgetUsd);
  const byId = new Map(priced.map((p) => [p.hotel.id, p]));

  const options: JourneyOption[] = [];
  for (const hotel of shortlist) {
    const entry = byId.get(hotel.id);
    if (!entry) continue;
    const rooms = entry.rooms.length ? entry.rooms : buildRooms(hotel, currency);
    if (!rooms.length) continue;
    const selectedRoom = rooms[0];
    const converted = {
      price: selectedRoom.price,
      originalPrice: selectedRoom.originalPrice,
      currency: selectedRoom.currency,
    };

    const area = hotel.location?.area || hotel.location?.description || params.city;
    const address = hotel.location?.description || `${area}, ${params.city}`;
    const lat = num(hotel.location?.coordinates?.latitude);
    const lng = num(hotel.location?.coordinates?.longitude);
    const coords = lat && lng ? { lat, lng } : undefined;
    const images = (hotel.images ?? []).filter(Boolean);
    const stars = hotel.starsLabel || (hotel.stars ? `${hotel.stars} stars` : "");
    const review =
      hotel.review?.score != null
        ? `${hotel.review.score}/5${hotel.review.label ? ` · ${hotel.review.label}` : ""}`
        : "";
    const labels = hotel.labels?.length
      ? hotel.labels
      : hotel.llmSummary?.summaryPhrases ?? [];

    options.push({
      id: `fw-stay-${hotel.id}`,
      name: hotel.name || "Hotel",
      detail: `${adults} adult${adults === 1 ? "" : "s"}${params.children ? ` · ${params.children} child${params.children === 1 ? "" : "ren"}` : ""} · ${params.nights} night${params.nights === 1 ? "" : "s"} · ${area}`,
      price: converted.price,
      features: [selectedRoom.board, selectedRoom.cancellation, ...labels.slice(0, 2)].filter(Boolean),
      provider: "live",
      source: "live",
      hotelCode: hotel.id,
      rateKey: selectedRoom.rateKey,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [
        stars,
        review,
        `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`,
      ].filter(Boolean),
      location: address,
      address,
      coords,
      description: labels.length ? labels.join(" · ") : undefined,
      images: images.length ? images : undefined,
      image: images[0],
      cancellation: selectedRoom.cancellation,
      rooms,
      selectedRoomId: selectedRoom.id,
      facts: [
        stars ? { label: "Category", value: stars } : null,
        review ? { label: "Guest rating", value: review } : null,
        { label: "Address", value: address },
        {
          label: "Stay",
          value: `${params.nights} night${params.nights === 1 ? "" : "s"} · ${params.checkIn} → ${params.checkOut}`,
        },
        {
          label: "Guests",
          value: `${adults} adult${adults === 1 ? "" : "s"}${params.children ? `, ${params.children} child${params.children === 1 ? "" : "ren"}` : ""}`,
        },
        {
          label: "Rooms available",
          value: `${rooms.length} room-rate option${rooms.length === 1 ? "" : "s"}`,
        },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    });
  }

  if (!options.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No bookable hotel rates found in ${params.city}.`,
    };
  }

  const sorted = [...options].sort((a, b) => a.price - b.price);
  if (sorted[0]) sorted[0].tag = "Lowest price";
  if (sorted[1]) sorted[1].tag = "Great value";
  for (let i = 2; i < sorted.length; i++) sorted[i].tag = "More choice";

  return { ok: true, options: sorted, cached: result.cached };
}

/** Enrich a selected hotel with fuller room offers from `/hotels/offers`. */
export async function fetchHotelOffers(params: {
  hotelId: string;
  destinationEntityId?: string;
  checkIn: string;
  checkOut: string;
  adults?: number;
  children?: number;
  childAges?: number[];
}): Promise<RoomOffer[] | null> {
  const adults = Math.max(1, params.adults ?? 2);
  const children = childrenAgesParam(params.children, params.childAges);
  const result = await gatewayGet<{
    currency?: string;
    offers?: HotelOfferRaw[];
  }>("/hotels/offers", {
    query: {
      hotelId: params.hotelId,
      destinationEntityId: params.destinationEntityId,
      checkin: params.checkIn,
      checkout: params.checkOut,
      adults,
      children,
      rooms: 1,
    },
    cacheKey: `gw:hotel-offers:v2:${params.hotelId}:${params.checkIn}:${params.checkOut}:${adults}:${children ?? 0}`,
  });
  if (!result.ok) return null;
  const currency = result.data.currency || "GBP";
  return buildRooms({ offers: result.data.offers ?? [] }, currency);
}
