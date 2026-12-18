"use client";

import * as React from "react";
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { cn } from "@/lib/utils";

type ScrollAreaTone = "light" | "dark";
type ScrollAreaOrientation = "vertical" | "horizontal" | "both";

function ScrollBar({
  className,
  thumbClassName,
  orientation = "vertical",
  tone = "light",
  ...props
}: Omit<ScrollAreaPrimitive.Scrollbar.Props, "className"> & {
  className?: string;
  thumbClassName?: string;
  tone?: ScrollAreaTone;
}) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "flex touch-none p-0.5 select-none",
        "data-vertical:h-full data-vertical:w-2.5 data-vertical:flex-col",
        "data-horizontal:h-2.5 data-horizontal:w-full data-horizontal:flex-row",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className={cn(
          "relative shrink-0 rounded-full transition-colors duration-150 data-vertical:w-full data-horizontal:h-full",
          tone === "light"
            ? "bg-ink-300/80 hover:bg-ink-400 data-scrolling:bg-ink-400"
            : "bg-white/20 hover:bg-white/35 data-scrolling:bg-white/40",
          thumbClassName,
        )}
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

type ScrollAreaProps = Omit<ScrollAreaPrimitive.Root.Props, "className"> & {
  className?: string;
  /** Classes applied to the scrollable viewport. */
  viewportClassName?: string;
  /** Classes applied to the inner content wrapper. */
  contentClassName?: string;
  /** Which custom scrollbar(s) to render. Defaults to vertical. */
  orientation?: ScrollAreaOrientation;
  /** Light surfaces use ink thumbs; dark panels use translucent white thumbs. */
  tone?: ScrollAreaTone;
  /** Ref forwarded to the scrollable viewport (e.g. for scroll-to-bottom). */
  viewportRef?: React.Ref<HTMLDivElement>;
  /** Extra props for the scrollable viewport (e.g. `onScroll`). */
  viewportProps?: Omit<
    ScrollAreaPrimitive.Viewport.Props,
    "children" | "className" | "ref"
  >;
};

function ScrollArea({
  className,
  viewportClassName,
  contentClassName,
  children,
  orientation = "vertical",
  tone = "light",
  viewportRef,
  viewportProps,
  ...props
}: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative flex flex-col", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        ref={viewportRef}
        className={cn(
          "min-h-0 w-full flex-auto rounded-[inherit] outline-none transition-[color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring/30",
          viewportClassName,
        )}
        {...viewportProps}
      >
        <ScrollAreaPrimitive.Content
          data-slot="scroll-area-content"
          className={contentClassName}
          style={{ minWidth: orientation === "vertical" ? 0 : "fit-content" }}
        >
          {children}
        </ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>
      {(orientation === "vertical" || orientation === "both") && (
        <ScrollBar orientation="vertical" tone={tone} />
      )}
      {(orientation === "horizontal" || orientation === "both") && (
        <ScrollBar orientation="horizontal" tone={tone} />
      )}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

export { ScrollArea, ScrollBar };
