"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export type StayMapCanvasProps = {
  center: { lat: number; lng: number };
  label?: string;
  zoom?: number;
  interactive?: boolean;
  className?: string;
};

function stayPin(label?: string) {
  const safeLabel = label ? label.replace(/</g, "&lt;").slice(0, 28) : "Stay";
  return L.divIcon({
    className: "doablely-map-pin",
    html: `<div style="position:relative;width:26px;height:26px;">
      <span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:20px;height:20px;border-radius:999px;background:#0b7e6c;border:3px solid #fff;box-shadow:0 0 0 4px rgb(11 126 108 / 0.2), 0 4px 10px rgb(11 22 28 / 0.45);display:block;"></span>
      <span style="position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:inline-flex;align-items:center;gap:4px;background:#0b161c;color:#f4f7f8;font:600 10px/1 ui-sans-serif,system-ui,sans-serif;padding:5px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 6px 14px -6px rgb(11 22 28 / 0.6);pointer-events:none;">${safeLabel}</span>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function Recenter({ center, zoom }: { center: { lat: number; lng: number }; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom, { animate: false });
  }, [center.lat, center.lng, zoom, map]);
  return null;
}

export default function StayMapCanvas({
  center,
  label,
  zoom = 15,
  interactive = false,
  className = "h-full w-full",
}: StayMapCanvasProps) {
  const icon = useMemo(() => stayPin(label), [label]);
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      minZoom={3}
      maxZoom={19}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      dragging={interactive}
      touchZoom={interactive}
      zoomControl={false}
      attributionControl={false}
      className={`${className} doablely-map relative z-0 isolate`}
      style={{ background: "#f4f7f8" }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        subdomains={["a", "b", "c"]}
        maxZoom={19}
      />
      <Marker position={[center.lat, center.lng]} icon={icon} />
      <Recenter center={center} zoom={zoom} />
    </MapContainer>
  );
}
