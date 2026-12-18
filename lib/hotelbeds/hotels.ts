import "server-only";

import { hotelbedsFetch, isSuiteDisabled } from "@/lib/hotelbeds/client";
import { convertToUsd, formatOriginalAmount, usdToLocal } from "@/lib/hotelbeds/currency";
import { resolveDestinationCodes, sourceMarket } from "@/lib/hotelbeds/codes";
import { stripHtml } from "@/lib/hotelbeds/text";
import type { JourneyOption, RoomOffer } from "@/lib/journey-types";

/** Hotelbeds hotel image CDN: photos.hotelbeds.com/giata/{size}/{path}. */
const HOTEL_IMAGE_BASE = "https://photos.hotelbeds.com/giata";
type HotelImageSize = "bigger" | "medium" | "small";

type ContentImage = {
  imageTypeCode?: string;
  path?: string;
  visualOrder?: number;
  order?: number;
  roomCode?: string;
  roomType?: string;
  roomTypeCode?: string;
};

type ContentFacility = {
  facilityCode?: number;
  facilityGroupCode?: number;
  description?: { content?: string };
  number?: number;
  indYesOrNo?: boolean;
  indFee?: boolean;
};

type ContentRoomStay = {
  stayType?: string;
  description?: string;
  roomStayFacilities?: ContentFacility[];
};

type ContentRoom = {
  roomCode?: string;
  roomType?: string;
  characteristicCode?: string;
  minPax?: number;
  maxPax?: number;
  maxAdults?: number;
  maxChildren?: number;
  description?: { content?: string } | string;
  roomFacilities?: ContentFacility[];
  roomStays?: ContentRoomStay[];
};

type HotelContentHotel = {
  code?: number | string;
  name?: { content?: string };
  description?: { content?: string };
  address?: { content?: string; street?: string; number?: string };
  postalCode?: string;
  city?: { content?: string };
  coordinates?: { latitude?: number; longitude?: number };
  categoryCode?: string;
  images?: ContentImage[];
  facilities?: ContentFacility[];
  rooms?: ContentRoom[];
  web?: string;
};

type HotelContentResponse = {
  hotels?: HotelContentHotel[];
};

type FacilityType = {
  code?: number;
  facilityGroupCode?: number;
  description?: { content?: string };
};

type FacilityTypesResponse = {
  facilities?: FacilityType[];
};

type RoomTypeEntry = {
  code?: string;
  description?: string;
  typeDescription?: { content?: string };
  characteristicDescription?: { content?: string };
};

type RoomTypesResponse = {
  rooms?: RoomTypeEntry[];
};

export function hotelImageUrl(path: string, size: HotelImageSize = "bigger"): string {
  return `${HOTEL_IMAGE_BASE}/${size}/${path.replace(/^\/+/, "")}`;
}

function titleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) =>
      word.length <= 2 && word === word.toUpperCase()
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(" ");
}

/** Picks up to `limit` gallery images, preferring general/room shots over documents. */
function pickHotelImages(images: ContentImage[] | undefined, limit = 6): string[] {
  const list = [...(images ?? [])].filter((img) => img.path && img.path.length > 3);
  const rank = (code?: string) => {
    const c = (code ?? "").toUpperCase();
    if (c === "HAB" || c === "GEN" || c === "RES") return 0;
    if (c === "DEP" || c === "COM" || c === "SER") return 1;
    return 2;
  };
  return list
    .sort((a, b) => {
      const byRank = rank(a.imageTypeCode) - rank(b.imageTypeCode);
      if (byRank !== 0) return byRank;
      return (a.visualOrder ?? a.order ?? 999) - (b.visualOrder ?? b.order ?? 999);
    })
    .slice(0, limit)
    .map((img) => hotelImageUrl(img.path!));
}

function roomImages(images: ContentImage[] | undefined, roomCode: string | undefined, limit = 4): string[] {
  if (!roomCode) return [];
  return (images ?? [])
    .filter((img) => img.path && (img.roomCode ?? img.roomTypeCode) === roomCode)
    .slice(0, limit)
    .map((img) => hotelImageUrl(img.path!));
}

/** One cached bulk lookup of facility-type labels (group 60 = room facilities, 10/70 = hotel). */
async function fetchFacilityLabels(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const result = await hotelbedsFetch<FacilityTypesResponse>(
    "/hotel-content-api/1.0/types/facilities?language=ENG&useSecondaryLanguage=false&from=1&to=1000",
    { cacheKey: "hotel-content:facility-types", ttlMs: 24 * 60 * 60 * 1000 },
  );
  if (!result.ok) return map;
  for (const item of result.data?.facilities ?? []) {
    if (item.description?.content) {
      map.set(`${item.facilityGroupCode}:${item.code}`, item.description.content);
    }
  }
  return map;
}

/** One cached bulk lookup of room-type descriptions keyed by room code (e.g. DBL.ST). */
async function fetchRoomTypeLabels(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const result = await hotelbedsFetch<RoomTypesResponse>(
    "/hotel-content-api/1.0/types/rooms?language=ENG&useSecondaryLanguage=false&from=1&to=1000",
    { cacheKey: "hotel-content:room-types", ttlMs: 24 * 60 * 60 * 1000 },
  );
  if (!result.ok) return map;
  for (const item of result.data?.rooms ?? []) {
    if (item.code && item.description) map.set(item.code, item.description);
  }
  return map;
}

/**
 * One bulk Content API call for the shortlisted hotels: images, description,
 * address, room facilities and room photos. Failures are non-fatal.
 */
async function fetchHotelContent(
  hotelCodes: string[],
  language = "ENG",
): Promise<Map<string, HotelContentHotel>> {
  const map = new Map<string, HotelContentHotel>();
  if (!hotelCodes.length) return map;
  const codes = hotelCodes.slice(0, 20).join(",");
  const result = await hotelbedsFetch<HotelContentResponse>(
    `/hotel-content-api/1.0/hotels?codes=${encodeURIComponent(codes)}&language=${language}&useSecondaryLanguage=false&from=1&to=${Math.min(hotelCodes.length, 20)}`,
    {
      cacheKey: `hotel-content:${codes}:${language}`,
      ttlMs: 24 * 60 * 60 * 1000,
    },
  );
  if (!result.ok) return map;
  for (const hotel of result.data?.hotels ?? []) {
    if (hotel.code !== undefined) map.set(String(hotel.code), hotel);
  }
  return map;
}

type HotelbedsRate = {
  rateKey?: string;
  rateType?: string;
  rateClass?: string;
  net?: string | number;
  sellingRate?: string | number;
  boardCode?: string;
  boardName?: string;
  rooms?: number;
  adults?: number;
  children?: number;
  allotment?: number;
  cancellationPolicies?: Array<{ amount?: string | number; from?: string }>;
};

type HotelbedsRoom = {
  code?: string;
  name?: string;
  rates?: HotelbedsRate[];
};

type HotelbedsHotel = {
  code?: number | string;
  name?: string;
  categoryCode?: string;
  categoryName?: string;
  destinationCode?: string;
  destinationName?: string;
  zoneCode?: number;
  zoneName?: string;
  latitude?: string | number;
  longitude?: string | number;
  currency?: string;
  minRate?: string | number;
  maxRate?: string | number;
  rooms?: HotelbedsRoom[];
};

type HotelbedsAvailabilityResponse = {
  hotels?: {
    hotels?: HotelbedsHotel[];
  };
};

export type HotelSummary = {
  code: string;
  name: string;
  zone: string;
  category: string;
  currency: string;
  address?: string;
  coords?: { lat: number; lng: number };
};

export type HotelSearchResult =
  | {
      ok: true;
      options: JourneyOption[];
      hotels: HotelSummary[];
      cached: boolean;
    }
  | { ok: false; reason: string; message: string };

export type HotelSearchParams = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  /**
   * Max USD price for the whole stay. Sent to Hotelbeds as a maxRate filter
   * (converted to the local currency) so only affordable hotels come back.
   */
  maxBudgetUsd?: number;
  /** How many distinct hotels to surface (default 6). */
  limit?: number;
};

function num(value: string | number | undefined): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : 0;
}

function ratePrice(rate: HotelbedsRate): number {
  const selling = num(rate.sellingRate);
  if (selling > 0) return selling;
  return num(rate.net);
}

function boardLabel(rate: HotelbedsRate): string {
  const name = (rate.boardName ?? "").trim();
  if (name) {
    return name
      .toLowerCase()
      .split(/\s+/)
      .map((word) => (word === "and" ? "&" : word.charAt(0).toUpperCase() + word.slice(1)))
      .join(" ");
  }
  const code = (rate.boardCode ?? "").toUpperCase();
  if (code === "RO") return "Room only";
  if (code === "BB") return "Breakfast included";
  if (code === "HB") return "Half board";
  if (code === "FB") return "Full board";
  if (code === "AI") return "All inclusive";
  return code;
}

function cancellationLabel(rate: HotelbedsRate): string {
  const policies = rate.cancellationPolicies ?? [];
  if (!policies.length) return "Non-refundable";
  const freeUntil = policies.find((p) => num(p.amount) === 0);
  return freeUntil ? "Free cancellation" : "Non-refundable";
}

function roomFacilityLabels(room: ContentRoom | undefined, labels: Map<string, string>): string[] {
  const out: string[] = [];
  const push = (value?: string) => {
    const clean = (value ?? "").trim();
    if (clean && !out.includes(clean)) out.push(clean);
  };
  for (const facility of room?.roomFacilities ?? []) {
    if (facility.indYesOrNo === false) continue;
    const label = facility.description?.content ?? labels.get(`${facility.facilityGroupCode}:${facility.facilityCode}`);
    if (!label) continue;
    // Skip pure counters like "Number of bedrooms" unless they carry a number.
    if (facility.number && facility.number > 1 && /number|size|bedroom/i.test(label)) {
      push(`${label}: ${facility.number}`);
    } else {
      push(label);
    }
  }
  for (const stay of room?.roomStays ?? []) {
    for (const facility of stay.roomStayFacilities ?? []) {
      const label =
        facility.description?.content ?? labels.get(`${facility.facilityGroupCode}:${facility.facilityCode}`);
      if (label) push(facility.number && facility.number > 1 ? `${facility.number} × ${label}` : label);
    }
  }
  return out.slice(0, 8);
}

/** Builds every bookable room + rate combination for a hotel, sorted cheapest first. */
function buildRoomOffers(
  hotel: HotelbedsHotel,
  content: HotelContentHotel | undefined,
  facilityLabels: Map<string, string>,
  roomTypeLabels: Map<string, string>,
  nights: number,
): RoomOffer[] {
  const currency = hotel.currency ?? "EUR";
  const contentRooms = content?.rooms ?? [];
  const offers: RoomOffer[] = [];

  for (const room of hotel.rooms ?? []) {
    const roomCode = (room.code ?? "").toUpperCase();
    const contentRoom =
      contentRooms.find((r) => (r.roomCode ?? "").toUpperCase() === roomCode) ??
      contentRooms.find((r) => r.roomType && roomCode.startsWith(r.roomType));
    const contentDesc =
      typeof contentRoom?.description === "string"
        ? contentRoom.description
        : contentRoom?.description?.content;
    const baseName =
      contentDesc?.trim() ||
      roomTypeLabels.get(roomCode) ||
      room.name?.trim() ||
      roomCode;
    const features = roomFacilityLabels(contentRoom, facilityLabels);
    const images = roomImages(content?.images, roomCode, 4);

    for (const rate of room.rates ?? []) {
      if (!rate.rateKey) continue;
      const localPrice = ratePrice(rate);
      if (localPrice <= 0) continue;
      const converted = convertToUsd(localPrice, currency);
      const board = boardLabel(rate);
      const cancellation = cancellationLabel(rate);
      offers.push({
        id: `room-${roomCode}-${rate.rateKey.slice(-10)}`,
        roomCode,
        name: titleCase(baseName),
        board,
        boardCode: rate.boardCode,
        cancellation,
        price: converted.price,
        originalPrice: converted.originalPrice,
        currency: converted.currency,
        rateKey: rate.rateKey,
        rateType: rate.rateType,
        maxAdults: contentRoom?.maxAdults,
        maxChildren: contentRoom?.maxChildren,
        maxPax: contentRoom?.maxPax,
        description: `${nights} night${nights === 1 ? "" : "s"} · ${board}${cancellation === "Free cancellation" ? " · Free cancellation" : ""}`,
        features,
        images,
      });
    }
  }

  return offers.sort((a, b) => a.price - b.price);
}

/** Picks up to `limit` distinct hotels spread across the affordable price range. */
function pickHotels<T extends { price: number }>(items: T[], limit: number): T[] {
  if (items.length <= limit) return [...items].sort((a, b) => a.price - b.price);
  const sorted = [...items].sort((a, b) => a.price - b.price);
  const picks: T[] = [];
  for (let i = 0; i < limit; i++) {
    const index = Math.round((i * (sorted.length - 1)) / (limit - 1));
    const candidate = sorted[index];
    if (candidate && !picks.includes(candidate)) picks.push(candidate);
  }
  for (const candidate of sorted) {
    if (picks.length >= limit) break;
    if (!picks.includes(candidate)) picks.push(candidate);
  }
  return picks;
}

export async function searchHotels(params: HotelSearchParams): Promise<HotelSearchResult> {
  const codes = await resolveDestinationCodes(params.city, params.country);
  if (!codes.coords) {
    return {
      ok: false,
      reason: "no_results",
      message: `Could not resolve coordinates for ${params.city}.`,
    };
  }

  // Convert the USD budget cap to the local currency for the API filter.
  const maxLocal =
    params.maxBudgetUsd && params.maxBudgetUsd > 0
      ? usdToLocal(params.maxBudgetUsd, "EUR")
      : undefined;
  const limit = Math.max(1, Math.min(params.limit ?? 6, 12));

  const body = {
    stay: { checkIn: params.checkIn, checkOut: params.checkOut },
    occupancies: [
      {
        rooms: 1,
        adults: Math.max(1, params.adults),
        children: Math.max(0, params.children),
      },
    ],
    geolocation: {
      latitude: codes.coords.lat,
      longitude: codes.coords.lng,
      radius: 15,
      unit: "km",
    },
    filter: {
      maxHotels: 40,
      maxRatesPerRoom: 3,
      minCategory: 2,
      maxCategory: 5,
      ...(maxLocal ? { maxRate: maxLocal } : {}),
    },
    sourceMarket: sourceMarket(),
    language: "ENG",
  };

  const result = await hotelbedsFetch<HotelbedsAvailabilityResponse>("/hotel-api/1.0/hotels", {
    method: "POST",
    body,
    cacheKey: `hotels:${params.city.toLowerCase()}:${params.checkIn}:${params.checkOut}:${params.adults}:${params.children}:${maxLocal ?? "all"}:${limit}`,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  const hotels = result.data?.hotels?.hotels ?? [];
  if (!hotels.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No Hotelbeds stays available in ${params.city} for those dates.`,
    };
  }

  // Keep only hotels that have at least one bookable rate.
  const bookable = hotels
    .map((hotel) => {
      const lowest = (hotel.rooms ?? [])
        .flatMap((room) => (room.rates ?? []).map(ratePrice))
        .filter((p) => p > 0)
        .sort((a, b) => a - b)[0];
      return lowest ? { hotel, price: lowest } : null;
    })
    .filter((x): x is { hotel: HotelbedsHotel; price: number } => Boolean(x));

  if (!bookable.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No bookable Hotelbeds rates found in ${params.city}.`,
    };
  }

  const shortlist = pickHotels(bookable, limit);
  const shortlistCodes = shortlist
    .map((entry) => String(entry.hotel.code ?? ""))
    .filter(Boolean);

  // Fetch content lookups unless the content suite is disabled on this key.
  // The rate limiter short-circuits when its daily quota is spent (no network
  // call), and successful responses sync the bucket from Hotelbeds' headers —
  // so a stale local counter self-heals as soon as the API has quota again.
  // When content is unavailable, stays still get address/coords/rooms from
  // the availability response.
  const contentDisabled = isSuiteDisabled("/hotel-content-api/1.0/");
  const [contentByCode, facilityLabels, roomTypeLabels] = !contentDisabled
    ? await Promise.all([
        fetchHotelContent(shortlistCodes),
        fetchFacilityLabels(),
        fetchRoomTypeLabels(),
      ])
    : [new Map<string, HotelContentHotel>(), new Map<string, string>(), new Map<string, string>()];

  const candidates: Array<{ option: JourneyOption; price: number; hotel: HotelSummary }> = [];
  for (const entry of shortlist) {
    const { hotel, price } = entry;
    const hotelCode = String(hotel.code ?? "");
    if (!hotelCode) continue;
    const content = contentByCode.get(hotelCode);
    const hotelName = hotel.name ?? content?.name?.content ?? "";
    if (!hotelName) continue;

    const currency = hotel.currency ?? "EUR";
    const converted = convertToUsd(price, currency);
    const rooms = buildRoomOffers(hotel, content, facilityLabels, roomTypeLabels, params.nights);
    if (!rooms.length) continue;
    const selectedRoom = rooms[0];

    const zone = hotel.zoneName ?? hotel.destinationName ?? params.city;
    const category = hotel.categoryName ?? hotel.categoryCode ?? "";
    const description = stripHtml(content?.description?.content);
    const images = pickHotelImages(content?.images, 8);
    const street = content?.address?.content?.trim() || content?.address?.street?.trim() || "";
    const postal = content?.postalCode?.trim() || "";
    const cityName = content?.city?.content?.trim() || params.city;
    const address = [street, postal, cityName].filter(Boolean).join(", ");
    const fullAddress = address || `${zone}, ${params.city}`;
    const lat = num(hotel.latitude) || num(content?.coordinates?.latitude);
    const lng = num(hotel.longitude) || num(content?.coordinates?.longitude);
    const coords = lat && lng ? { lat, lng } : undefined;

    const features = [selectedRoom.board, selectedRoom.cancellation].filter(Boolean);

    const option: JourneyOption = {
      id: `hb-stay-${hotelCode}`,
      name: hotelName,
      detail: `${zone} · ${params.nights} night${params.nights === 1 ? "" : "s"} · ${rooms.length} room${rooms.length === 1 ? "" : "s"} from ${formatOriginalAmount(rooms[0].originalPrice, rooms[0].currency)}`,
      price: converted.price,
      features,
      provider: "hotelbeds",
      source: "live",
      hotelCode,
      rateKey: selectedRoom.rateKey,
      rateType: selectedRoom.rateType,
      currency: converted.currency,
      originalPrice: converted.originalPrice,
      meta: [category, `${formatOriginalAmount(converted.originalPrice, converted.currency)} total`].filter(Boolean),
      location: fullAddress,
      address: fullAddress,
      coords,
      description: description || undefined,
      images: images.length ? images : undefined,
      image: images[0],
      cancellation: selectedRoom.cancellation,
      rooms,
      selectedRoomId: selectedRoom.id,
      facts: [
        category ? { label: "Category", value: category } : null,
        { label: "Address", value: fullAddress },
        { label: "Stay", value: `${params.nights} night${params.nights === 1 ? "" : "s"} · ${params.checkIn} → ${params.checkOut}` },
        { label: "Guests", value: `${params.adults} adult${params.adults === 1 ? "" : "s"}${params.children ? `, ${params.children} child${params.children === 1 ? "" : "ren"}` : ""}` },
        { label: "Rooms available", value: `${rooms.length} room-rate option${rooms.length === 1 ? "" : "s"}` },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact)),
    };

    candidates.push({
      option,
      price: converted.price,
      hotel: { code: hotelCode, name: hotelName, zone, category, currency, address: fullAddress, coords },
    });
  }

  if (!candidates.length) {
    return {
      ok: false,
      reason: "no_results",
      message: `No bookable Hotelbeds rates found in ${params.city}.`,
    };
  }

  const sortedPicks = [...candidates].sort((a, b) => a.price - b.price);
  if (sortedPicks[0]) sortedPicks[0].option.tag = "Lowest price";
  if (sortedPicks[1]) sortedPicks[1].option.tag = "Great value";
  for (let i = 2; i < sortedPicks.length; i++) {
    sortedPicks[i].option.tag = "More choice";
  }

  return {
    ok: true,
    options: sortedPicks.map((p) => p.option),
    hotels: sortedPicks.map((p) => p.hotel),
    cached: result.cached,
  };
}
