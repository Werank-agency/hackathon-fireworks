"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type PhotoGalleryProps = {
  images: string[];
  title?: string;
  /** Number of thumbnails to show before the "+N" overflow chip. */
  limit?: number;
  className?: string;
};

/** Horizontal thumbnail strip with a lightbox (prev/next + counter). */
export function PhotoGallery({ images, title, limit = 6, className }: PhotoGalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const mounted = typeof document !== "undefined";
  const visible = images.slice(0, limit);
  const extra = images.length - visible.length;

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenIndex(null);
      if (event.key === "ArrowRight") {
        setOpenIndex((i) => (i === null ? i : (i + 1) % images.length));
      }
      if (event.key === "ArrowLeft") {
        setOpenIndex((i) =>
          i === null ? i : (i - 1 + images.length) % images.length,
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, images.length]);

  if (!images.length) return null;

  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-2", className)}>
        {visible.map((src, index) => (
          <button
            key={`${src}-${index}`}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex(index);
            }}
            aria-label={`Open photo ${index + 1} of ${images.length}`}
            className="focus-ring group relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-line bg-cream transition-colors hover:border-lagoon/50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </button>
        ))}
        {extra > 0 && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex(visible.length);
            }}
            className="focus-ring inline-flex h-14 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[11px] font-semibold text-ink-2 transition-colors hover:border-lagoon/50 hover:text-ink"
          >
            <Images aria-hidden="true" className="size-3.5" />
            +{extra}
          </button>
        )}
      </div>

      {openIndex !== null && mounted && createPortal(
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={title ? `Photos of ${title}` : "Photo gallery"}
          onClick={() => setOpenIndex(null)}
        >
          <div
            className="relative flex max-h-[92svh] w-full max-w-4xl flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-2 text-white">
              <span className="min-w-0 truncate text-sm font-semibold">
                {title ?? "Photos"}
              </span>
              <span className="inline-flex items-center gap-2 text-xs text-on-dark-muted tabular-nums">
                {openIndex + 1} / {images.length}
                <button
                  type="button"
                  onClick={() => setOpenIndex(null)}
                  aria-label="Close gallery"
                  className="focus-ring grid size-8 place-items-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </span>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-ink-950">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={images[openIndex]}
                alt=""
                className="max-h-[72svh] w-full object-contain"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenIndex((i) =>
                        i === null ? i : (i - 1 + images.length) % images.length,
                      )
                    }
                    aria-label="Previous photo"
                    className="focus-ring absolute top-1/2 left-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-md transition-colors hover:bg-white"
                  >
                    <ChevronLeft aria-hidden="true" className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenIndex((i) => (i === null ? i : (i + 1) % images.length))
                    }
                    aria-label="Next photo"
                    className="focus-ring absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-md transition-colors hover:bg-white"
                  >
                    <ChevronRight aria-hidden="true" className="size-5" />
                  </button>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-2 flex justify-center gap-1.5 overflow-x-auto pb-1">
                {images.map((src, index) => (
                  <button
                    key={`${src}-dot-${index}`}
                    type="button"
                    onClick={() => setOpenIndex(index)}
                    aria-label={`Photo ${index + 1}`}
                    className={cn(
                      "h-10 w-14 shrink-0 overflow-hidden rounded-md border transition-opacity",
                      index === openIndex
                        ? "border-white opacity-100"
                        : "border-transparent opacity-55 hover:opacity-90",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
