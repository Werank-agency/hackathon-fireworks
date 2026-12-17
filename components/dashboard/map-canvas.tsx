"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Crosshair, Minus, Plus } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/city-coords";

export type MapFocus = {
  lat: number;
  lng: number;
  zoom: number;
  /** Bumped on every request so re-selecting the same place still flies there. */
  nonce: number;
};

export type PickSource = "click" | "drag";

const STREET_ZOOM = 17;

function pinIcon(label?: string) {
  const safeLabel = label
    ? label.replace(/</g, "&lt;").slice(0, 32)
    : "Pickup point";
  return L.divIcon({
    className: "doable-map-pin",
    html: `<div style="position:relative;width:26px;height:26px;">
      <span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:20px;height:20px;border-radius:999px;background:#b4471f;border:3px solid #fff;box-shadow:0 0 0 4px rgb(180 71 31 / 0.18), 0 4px 10px rgb(43 33 27 / 0.45);display:block;"></span>
      <span style="position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:inline-flex;align-items:center;gap:4px;background:#2b211b;color:#fff;font:600 10px/1 ui-sans-serif,system-ui,sans-serif;padding:5px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 6px 14px -6px rgb(43 33 27 / 0.6);pointer-events:none;">${safeLabel}</span>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function ClickToPick({
  onPick,
}: {
  onPick: (lat: number, lng: number, source: PickSource) => void;
}) {
  const map = useMap();
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng, "click");
      // Zoom in to street level so the address under the pin is readable.
      if (map.getZoom() < STREET_ZOOM) {
        map.flyTo(event.latlng, STREET_ZOOM, { duration: 0.7 });
      }
    },
  });
  return null;
}

function FocusOnRequest({ focus }: { focus: MapFocus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    map.flyTo([focus.lat, focus.lng], focus.zoom, { duration: 0.8 });
    // Only react to explicit requests, not to incidental zoom changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return null;
}

function DraggableMarker({
  position,
  icon,
  onPick,
}: {
  position: LatLng;
  icon: L.DivIcon;
  onPick: (lat: number, lng: number, source: PickSource) => void;
}) {
  const map = useMap();
  return (
    <Marker
      position={[position.lat, position.lng]}
      icon={icon}
      draggable
      eventHandlers={{
        dragend(event) {
          const target = event.target as L.Marker;
          const latlng = target.getLatLng();
          // If the pin was moved at a wide zoom, fly in so the street address
          // is visible right away.
          if (map.getZoom() < 15) {
            map.flyTo(latlng, STREET_ZOOM, { duration: 0.7 });
          }
          onPick(latlng.lat, latlng.lng, "drag");
        },
      }}
    />
  );
}

function MapControls({
  marker,
  onZoomChange,
}: {
  marker: LatLng | null;
  onZoomChange?: (zoom: number) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());

  useMapEvents({
    zoomend() {
      const next = map.getZoom();
      setZoom(next);
      onZoomChange?.(next);
    },
  });

  useEffect(() => {
    onZoomChange?.(map.getZoom());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <div
      className="absolute top-2.5 right-2.5 z-[800] flex flex-col overflow-hidden rounded-xl border border-ink/10 bg-white/95 shadow-[0_8px_20px_-10px_rgb(43_33_27/0.45)] backdrop-blur-sm"
      onMouseDown={stop}
      onDoubleClick={stop}
      onClick={stop}
      onTouchStart={stop}
    >
      <button
        type="button"
        aria-label="Zoom in"
        disabled={zoom >= map.getMaxZoom()}
        onClick={() => map.zoomIn()}
        className="focus-ring grid size-8 place-items-center text-ink/75 transition-colors hover:bg-cream hover:text-ink disabled:opacity-35"
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
      <span className="grid h-5 place-items-center border-y border-ink/[0.07] font-mono text-[9px] font-semibold text-ink/45 tabular-nums">
        {zoom}
      </span>
      <button
        type="button"
        aria-label="Zoom out"
        disabled={zoom <= map.getMinZoom()}
        onClick={() => map.zoomOut()}
        className="focus-ring grid size-8 place-items-center text-ink/75 transition-colors hover:bg-cream hover:text-ink disabled:opacity-35"
      >
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Zoom to street level"
        title="Zoom to street level"
        onClick={() => {
          const target = marker ?? map.getCenter();
          map.flyTo([target.lat, target.lng], STREET_ZOOM, { duration: 0.7 });
        }}
        className="focus-ring grid size-8 place-items-center border-t border-ink/[0.07] text-terracotta-deep transition-colors hover:bg-clay"
      >
        <Crosshair aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export type MapCanvasProps = {
  center: LatLng;
  zoom?: number;
  marker: LatLng | null;
  markerLabel?: string;
  /** Explicit fly-to request (e.g. after choosing a postcode search result). */
  focus?: MapFocus | null;
  onPick: (lat: number, lng: number, source: PickSource) => void;
  onZoomChange?: (zoom: number) => void;
};

export default function MapCanvas({
  center,
  zoom = 11,
  marker,
  markerLabel,
  focus,
  onPick,
  onZoomChange,
}: MapCanvasProps) {
  const icon = useMemo(() => pinIcon(markerLabel), [markerLabel]);
  const mapRef = useRef<L.Map | null>(null);

  return (
    <MapContainer
      ref={mapRef}
      center={[center.lat, center.lng]}
      zoom={zoom}
      minZoom={3}
      maxZoom={19}
      scrollWheelZoom
      doubleClickZoom
      touchZoom
      zoomControl={false}
      attributionControl={false}
      className="h-full w-full doable-map"
      style={{ background: "#f6e4d8" }}
    >
      {/* OpenStreetMap standard tiles — free, no API key required */}
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        subdomains={["a", "b", "c"]}
        maxZoom={19}
      />
      <ClickToPick onPick={onPick} />
      <FocusOnRequest focus={focus ?? null} />
      {marker && (
        <DraggableMarker position={marker} icon={icon} onPick={onPick} />
      )}
      <MapControls marker={marker} onZoomChange={onZoomChange} />
    </MapContainer>
  );
}
