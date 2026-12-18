"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { MapPin, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const StayMapCanvas = dynamic(() => import("@/components/dashboard/stay-map-canvas"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-clay" />,
});

export type StayMapProps = {
  coords: { lat: number; lng: number };
  label?: string;
  address?: string;
  /** Height class for the inline preview map. */
  className?: string;
};

/**
 * Inline minimap for a stay with an expandable full-size modal map.
 * The preview is non-interactive so card clicks still select the option.
 */
export function StayMap({ coords, label, address, className }: StayMapProps) {
  const [open, setOpen] = useState(false);
  const mounted = typeof document !== "undefined";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div
        className={cn(
          // `isolate` traps Leaflet's internal pane z-indexes (400–700) inside
          // this wrapper so they can never paint above the expanded-map dialog.
          "relative isolate overflow-hidden rounded-xl border border-line bg-cream",
          className ?? "h-28 w-full",
        )}
      >
        <StayMapCanvas center={coords} label={label} zoom={14} interactive={false} />
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          aria-label="Expand map"
          className="focus-ring absolute right-2 bottom-2 z-[800] inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-ink-2 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-ink"
        >
          <Maximize2 aria-hidden="true" className="size-3" />
          Expand map
        </button>
      </div>

      {open && mounted && createPortal(
        <div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-ink/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={label ? `Map of ${label}` : "Stay location map"}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="modal-in flex max-h-[92svh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-[0_30px_80px_-30px_rgb(30_22_17/0.45)] sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-lagoon-deep uppercase">
                  <MapPin aria-hidden="true" className="size-3" />
                  Stay location
                </p>
                <h3 className="mt-1 truncate font-display text-lg font-semibold text-ink">
                  {label ?? "Your stay"}
                </h3>
                {address && (
                  <p className="mt-0.5 text-xs leading-snug text-ink-3">{address}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close map"
                className="focus-ring grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-cream hover:text-ink"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="h-[58svh] min-h-[320px] w-full sm:h-[60svh]">
              <StayMapCanvas
                center={coords}
                label={label}
                zoom={16}
                interactive
                className="h-full w-full"
              />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
