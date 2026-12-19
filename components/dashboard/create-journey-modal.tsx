"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  LocateFixed,
  MapPin,
  Move,
  Plane,
  Search,
  X,
} from "lucide-react";
import {
  LOCAL_ORIGINS,
  QUICK_ORIGIN_COUNTRIES,
  cityCoords,
  reverseGeocode,
  reverseGeocodeAddress,
  searchPlaces,
  type LatLng,
  type PlaceSuggestion,
} from "@/lib/city-coords";
import {
  citiesForCountry,
  listCountries,
} from "@/lib/journey-engine";
import {
  checkOutFor,
  defaultCheckIn,
  formatShortDate,
  todayISO,
} from "@/lib/dates";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const MapCanvas = dynamic(
  () => import("@/components/dashboard/map-canvas"),
  { ssr: false },
);

const STREET_ZOOM = 17;

export type NewJourneyDraft = {
  origin: string;
  country: string;
  city: string;
  nights: number;
  budget: number;
  checkIn: string;
  firstMessage: string;
  /** Home pickup point captured on the map (for home ↔ airport transfers). */
  originCoords?: { lat: number; lng: number } | null;
  originAddress?: string;
};

const BUDGET_PRESETS = [500, 750, 1000, 1500];
const NIGHT_PRESETS = [3, 5, 7, 10];

export function CreateJourneyModal({
  onClose,
  onCreate,
  onTypeInstead,
  creating,
}: {
  onClose: () => void;
  onCreate: (draft: NewJourneyDraft) => void;
  onTypeInstead?: () => void;
  creating: boolean;
}) {
  const countries = useMemo(() => listCountries(), []);
  const [origin, setOrigin] = useState("London");
  const [originCoords, setOriginCoords] = useState<LatLng | null>({
    lat: 51.5074,
    lng: -0.1278,
  });
  const [address, setAddress] = useState("");
  const [mapZoom, setMapZoom] = useState(11);
  const [mapFocus, setMapFocus] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);
  const focusNonceRef = useRef(0);
  const [country, setCountry] = useState("Portugal");
  const cities = useMemo(() => citiesForCountry(country), [country]);
  const [city, setCity] = useState("Lisbon");
  const [nights, setNights] = useState(5);
  const [checkIn, setCheckIn] = useState(() => defaultCheckIn());
  const [budget, setBudget] = useState("750");
  const [touched, setTouched] = useState(false);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>(
    LOCAL_ORIGINS.slice(0, 6),
  );
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const destinationCoords = useMemo(() => cityCoords(city), [city]);
  const mapCenter = originCoords ?? destinationCoords ?? { lat: 51.5074, lng: -0.1278 };

  const flyTo = useCallback((lat: number, lng: number, zoom: number) => {
    focusNonceRef.current += 1;
    setMapFocus({ lat, lng, zoom, nonce: focusNonceRef.current });
    setMapZoom(zoom);
  }, []);

  const resolveAddress = useCallback(
    async (lat: number, lng: number) => {
      setReverseLoading(true);
      try {
        const found = await reverseGeocodeAddress(lat, lng);
        if (found) {
          setAddress(found.address);
          setOrigin(found.shortName);
        } else {
          setOrigin(await reverseGeocode(lat, lng));
          setAddress("");
        }
      } finally {
        setReverseLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!searchBoxRef.current) return;
      if (!searchBoxRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  const runSearch = useCallback((value: string) => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      try {
        const results = await searchPlaces(value, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(results);
        }
      } catch {
        // Aborted or network error — keep the last good suggestions.
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 260);
  }, []);

  const choosePlace = (place: PlaceSuggestion) => {
    setOrigin(place.shortName);
    setOriginCoords({ lat: place.lat, lng: place.lng });
    setQuery("");
    setSearchOpen(false);
    setMapError(null);
    // Fly the map in to the selected postcode so the pickup point is visible.
    flyTo(place.lat, place.lng, STREET_ZOOM);
    void resolveAddress(place.lat, place.lng);
  };

  const pickOnMap = useCallback(
    async (lat: number, lng: number, source: "click" | "drag") => {
      setOriginCoords({ lat, lng });
      setMapError(null);
      setQuery("");
      // A dragged pin stays where the user left it; a tap zooms in to street
      // level (handled inside the map) so the address is readable.
      if (source === "drag" && mapZoom < 15) {
        flyTo(lat, lng, STREET_ZOOM);
      }
      await resolveAddress(lat, lng);
    },
    [flyTo, mapZoom, resolveAddress],
  );

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setMapError("Location is not available in this browser — search or tap the map instead.");
      return;
    }
    setLocating(true);
    setMapError(null);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setOriginCoords({ lat, lng });
        flyTo(lat, lng, STREET_ZOOM);
        await resolveAddress(lat, lng);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setMapError("Couldn't access your location — search or tap the map instead.");
      },
      { timeout: 8000 },
    );
  };

  const parsedBudget = Number.parseInt(budget.replace(/[^\d]/g, ""), 10);
  const budgetValid = Number.isFinite(parsedBudget) && parsedBudget >= 150;
  const safeNights = Math.min(30, Math.max(1, Math.round(nights) || 5));
  const minDate = todayISO();
  const safeCheckIn = checkIn && checkIn >= minDate ? checkIn : defaultCheckIn();
  const safeCheckOut = checkOutFor(safeCheckIn, safeNights);
  const originLabel = origin.trim() || "London";
  // When the pin was moved, include the street address in the first message so
  // the agent can pick up the transfer from the exact spot.
  const pickupDetail = address.trim();
  const fromPhrase = pickupDetail
    ? `${originLabel} (pickup at ${pickupDetail})`
    : originLabel;

  const submit = () => {
    setTouched(true);
    if (!budgetValid) return;
    onCreate({
      origin: originLabel,
      country,
      city,
      nights: safeNights,
      budget: parsedBudget,
      checkIn: safeCheckIn,
      firstMessage: `Plan a ${safeNights}-night trip from ${fromPhrase} to ${city}, ${country} for $${parsedBudget.toLocaleString("en-US")}, check-in ${safeCheckIn}`,
      originCoords: originCoords ? { lat: originCoords.lat, lng: originCoords.lng } : null,
      originAddress: pickupDetail || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-journey-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-in flex max-h-[94svh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white text-ink shadow-[0_30px_80px_-30px_rgb(30_22_17/0.45)] sm:max-h-[92svh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-7 sm:pt-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-lagoon-deep uppercase">
              New journey
            </p>
            <h2
              id="new-journey-title"
              className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-[1.7rem]"
            >
              From where to where?
            </h2>
            {onTypeInstead && (
              <button
                type="button"
                onClick={onTypeInstead}
                className="focus-ring mt-2 text-xs font-semibold text-lagoon-deep hover:underline"
              >
                Type it in the chat instead
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-cream hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <ScrollArea
          className="min-h-0 flex-1"
          viewportClassName="px-5 pb-5 sm:px-7 sm:pb-7"
        >
          {/* FROM — postcode / place search + map */}
          <div className="rounded-2xl border border-line bg-cream/60 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                <span className="grid size-5 place-items-center rounded-full bg-lagoon text-white">
                  <Plane aria-hidden="true" className="size-3 -rotate-45" />
                </span>
                From
              </span>
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-lagoon-deep transition-colors hover:bg-clay disabled:opacity-60"
              >
                <LocateFixed
                  aria-hidden="true"
                  className={cn("size-3.5", locating && "animate-spin")}
                />
                {locating ? "Locating…" : "Use my location"}
              </button>
            </div>

            <div ref={searchBoxRef} className="relative mt-2">
              <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-lagoon/50 focus-within:ring-2 focus-within:ring-lagoon/10">
                <Search aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
                <label htmlFor="origin-search" className="sr-only">
                  Your starting postcode or place
                </label>
                <input
                  id="origin-search"
                  type="text"
                  autoComplete="off"
                  value={query}
                  placeholder={
                    reverseLoading
                      ? "Finding your place…"
                      : "City, country or postcode — e.g. Warsaw, Poland, SW1A 1AA"
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuery(value);
                    setSearchOpen(true);
                    runSearch(value);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      if (suggestions[0]) choosePlace(suggestions[0]);
                    }
                  }}
                  className="h-11 w-full min-w-0 bg-transparent text-sm font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-3"
                />
                {searching && (
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-lagoon"
                  />
                )}
              </div>

              {searchOpen && (
                <div className="card-shadow absolute top-[calc(100%+6px)] right-0 left-0 z-30 overflow-hidden rounded-xl border border-line bg-white">
                  {suggestions.length === 0 ? (
                    <p className="px-3.5 py-3 text-xs text-ink-3">
                      No places found. Try a postcode or nearby town, or tap the map.
                    </p>
                  ) : (
                    <ScrollArea className="max-h-56" viewportClassName="py-1">
                      <ul>
                        {suggestions.map((place, index) => (
                          <li key={`${place.label}-${index}`}>
                            <button
                              type="button"
                              onClick={() => choosePlace(place)}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-ink transition-colors hover:bg-cream"
                            >
                              <MapPin
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-lagoon"
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {place.label}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-ink-4">
                                {place.source === "local" ? "Popular" : "OSM"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </ScrollArea>
                  )}
                </div>
              )}
            </div>

            <div className="relative mt-2.5 h-[210px] overflow-hidden rounded-xl border border-line bg-clay sm:h-[230px]">
              <MapCanvas
                center={mapCenter}
                zoom={mapZoom}
                marker={originCoords}
                markerLabel={originLabel}
                focus={mapFocus}
                onPick={(lat, lng, source) => void pickOnMap(lat, lng, source)}
                onZoomChange={setMapZoom}
              />
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[700] inline-flex items-center gap-1.5 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold text-ink-2 shadow-sm backdrop-blur-sm">
                <Move aria-hidden="true" className="size-3 text-lagoon" />
                Drag the pin or tap the map to set your pickup point
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="inline-flex min-w-0 items-center gap-1.5 text-xs text-ink-3">
                  <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-lagoon" />
                  <span className="truncate">
                    Departing from{" "}
                    <strong className="font-semibold text-ink">
                      {reverseLoading ? "…" : originLabel}
                    </strong>
                  </span>
                </p>
                {pickupDetail && (
                  <p className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[11px] leading-snug text-ink-2">
                    <Check
                      aria-hidden="true"
                      className="size-3 shrink-0 text-ink-700"
                    />
                    <span className="min-w-0 truncate">{pickupDetail}</span>
                    <span className="shrink-0 rounded-full bg-ink-100 px-1.5 py-0.5 text-[9px] font-semibold text-ink-800">
                      {mapZoom >= 15 ? "Street view" : "Pickup pin"}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ORIGIN_COUNTRIES.map(({ country, place }) => {
                  const active =
                    originLabel === place.shortName ||
                    originLabel.endsWith(`, ${country}`) ||
                    originLabel === country;
                  return (
                    <button
                      key={country}
                      type="button"
                      onClick={() => choosePlace(place)}
                      className={cn(
                        "focus-ring rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        active
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-white text-ink-3 hover:border-lagoon/40",
                      )}
                    >
                      {country}
                    </button>
                  );
                })}
              </div>
            </div>
            {mapError && (
              <p role="alert" className="mt-2 text-xs text-lagoon-deep">
                {mapError}
              </p>
            )}
          </div>

          {/* TO — country + city */}
          <div className="relative mt-3 rounded-2xl border border-line bg-cream/60 p-3.5 sm:p-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
              <span className="grid size-5 place-items-center rounded-full bg-ink-800 text-white">
                <MapPin aria-hidden="true" className="size-3" />
              </span>
              To
            </span>

            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="block">
                <span
                  id="new-country-label"
                  className="text-xs font-semibold text-ink-3"
                >
                  Country
                </span>
                <Select
                  items={countries.map((name) => ({ value: name, label: name }))}
                  value={country}
                  onValueChange={(next) => {
                    if (!next) return;
                    setCountry(next);
                    const first = citiesForCountry(next)[0];
                    setCity(first?.city ?? "");
                  }}
                >
                  <SelectTrigger
                    aria-labelledby="new-country-label"
                    className="focus-ring mt-1.5 h-11 w-full rounded-xl border-line bg-white px-3 text-sm font-medium text-ink transition-[border-color,box-shadow,background-color] duration-150 hover:border-lagoon/40 hover:bg-cream/60 focus-visible:border-lagoon/60 focus-visible:ring-2 focus-visible:ring-lagoon/15 aria-expanded:border-lagoon/60 aria-expanded:ring-2 aria-expanded:ring-lagoon/15 data-popup-open:border-lagoon/60 data-popup-open:ring-2 data-popup-open:ring-lagoon/15"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    sideOffset={6}
                    align="start"
                    alignItemWithTrigger={false}
                    className="max-h-64 rounded-xl border-0 bg-white p-1 text-ink shadow-[0_18px_44px_-16px_rgb(11_22_28/0.32),0_2px_6px_rgb(11_22_28/0.08)] ring-1 ring-line-strong/60"
                  >
                    {countries.map((name) => (
                      <SelectItem
                        key={name}
                        value={name}
                        className="cursor-pointer gap-2 rounded-lg py-2 pr-8 pl-2.5 text-sm font-medium text-ink-2 transition-colors duration-100 focus:bg-clay focus:text-lagoon-deep data-highlighted:bg-clay data-highlighted:text-lagoon-deep [&[data-selected]]:font-semibold [&[data-selected]]:text-ink [&_svg]:text-lagoon"
                      >
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="block">
                <span
                  id="new-city-label"
                  className="text-xs font-semibold text-ink-3"
                >
                  City
                </span>
                <Select
                  items={cities.map((item) => ({ value: item.city, label: item.city }))}
                  value={city}
                  onValueChange={(next) => {
                    if (next) setCity(next);
                  }}
                >
                  <SelectTrigger
                    aria-labelledby="new-city-label"
                    className="focus-ring mt-1.5 h-11 w-full rounded-xl border-line bg-white px-3 text-sm font-medium text-ink transition-[border-color,box-shadow,background-color] duration-150 hover:border-lagoon/40 hover:bg-cream/60 focus-visible:border-lagoon/60 focus-visible:ring-2 focus-visible:ring-lagoon/15 aria-expanded:border-lagoon/60 aria-expanded:ring-2 aria-expanded:ring-lagoon/15 data-popup-open:border-lagoon/60 data-popup-open:ring-2 data-popup-open:ring-lagoon/15"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    sideOffset={6}
                    align="start"
                    alignItemWithTrigger={false}
                    className="max-h-64 rounded-xl border-0 bg-white p-1 text-ink shadow-[0_18px_44px_-16px_rgb(11_22_28/0.32),0_2px_6px_rgb(11_22_28/0.08)] ring-1 ring-line-strong/60"
                  >
                    {cities.map((item) => (
                      <SelectItem
                        key={item.city}
                        value={item.city}
                        className="cursor-pointer gap-2 rounded-lg py-2 pr-8 pl-2.5 text-sm font-medium text-ink-2 transition-colors duration-100 focus:bg-clay focus:text-lagoon-deep data-highlighted:bg-clay data-highlighted:text-lagoon-deep [&[data-selected]]:font-semibold [&[data-selected]]:text-ink [&_svg]:text-lagoon"
                      >
                        {item.city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {destinationCoords && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-ink-3">
                <ArrowRight aria-hidden="true" className="size-3.5" />
                {originLabel} → {city}, {country}
                <span className="ml-1 rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-800">
                  {cityCoords(city) ? "Mapped" : "Offline map"}
                </span>
              </p>
            )}
          </div>

          {/* Departure date */}
          <div className="mt-3 rounded-2xl border border-line bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label htmlFor="new-checkin" className="block min-w-[11rem] flex-1">
                <span className="text-xs font-semibold text-ink-3">
                  Departure date
                </span>
                <input
                  id="new-checkin"
                  type="date"
                  min={minDate}
                  value={safeCheckIn}
                  onChange={(event) => {
                    const next = event.target.value;
                    setCheckIn(next && next >= minDate ? next : defaultCheckIn());
                  }}
                  className="focus-ring mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink outline-none focus:border-lagoon/50"
                />
              </label>
              <p className="text-xs leading-relaxed text-ink-3 sm:text-right">
                <span className="block font-semibold text-ink-2">
                  {formatShortDate(safeCheckIn)}
                </span>
                Check-out {formatShortDate(safeCheckOut)}
                <span className="block text-[11px] text-ink-3">
                  Live prices are fetched for these exact dates
                </span>
              </p>
            </div>
          </div>

          {/* Budget + nights */}
          <div className="mt-3 grid gap-3 sm:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-2xl border border-line bg-white p-3.5 sm:p-4">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="new-budget" className="text-xs font-semibold text-ink-3">
                  Whole-trip budget
                </label>
                <span className="hidden text-[10px] text-ink-3 sm:inline">
                  flights + stay + transportation + experiences
                </span>
              </div>
              <div
                className={cn(
                  "mt-1.5 flex items-center gap-2 rounded-xl border bg-white px-3 transition-colors focus-within:ring-2 focus-within:ring-lagoon/15",
                  touched && !budgetValid
                    ? "border-lagoon"
                    : "border-line focus-within:border-lagoon/50",
                )}
              >
                <span className="font-price text-xl font-semibold text-lagoon">$</span>
                <input
                  id="new-budget"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  className="h-11 w-full min-w-0 border-0 bg-transparent font-price text-2xl font-semibold tracking-tight text-ink tabular-nums outline-none"
                />
              </div>
              {touched && !budgetValid && (
                <p className="mt-1.5 text-xs text-lagoon-deep">
                  Enter a budget of at least $150.
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBudget(String(preset))}
                    className={cn(
                      "focus-ring rounded-md border px-2.5 py-1 font-price text-[11px] tabular-nums transition-colors",
                      parsedBudget === preset
                        ? "border-lagoon bg-lagoon text-white"
                        : "border-line bg-cream text-ink-2 hover:border-lagoon/40",
                    )}
                  >
                    ${preset.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-3.5 sm:p-4">
              <span className="text-xs font-semibold text-ink-3">Nights</span>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {NIGHT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNights(preset)}
                    className={cn(
                      "focus-ring rounded-lg border px-1 py-2 text-xs font-semibold transition-colors",
                      safeNights === preset
                        ? "border-ink bg-ink text-white"
                        : "border-line bg-cream text-ink-2 hover:border-line-strong",
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-3">
                {safeNights} {safeNights === 1 ? "night" : "nights"} in {city}
              </p>
            </div>
          </div>
        </ScrollArea>

        <div className="flex flex-col-reverse gap-2 border-t border-line bg-cream/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p className="inline-flex min-w-0 items-center gap-1.5 text-xs text-ink-3">
            <ArrowLeftRight aria-hidden="true" className="size-3.5 shrink-0 text-lagoon" />
            <span className="truncate">
              {originLabel} → {city}, {country} · {safeNights} nights · {formatShortDate(safeCheckIn)}
            </span>
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={creating}
            className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-lagoon px-5 text-sm font-semibold text-white transition-colors hover:bg-lagoon-deep disabled:opacity-60"
          >
            {creating ? "Starting…" : "Start planning"}
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
