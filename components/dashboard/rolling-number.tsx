"use client";

import { useEffect, useRef, useState, type TransitionEvent } from "react";
import { cn } from "@/lib/utils";

/** One digit's height in em; shared by the cell, the strip rows and the transform step. */
const STEP = 1.15;
const STRIP_LENGTH = 30;
const STRIP_DIGITS = Array.from({ length: STRIP_LENGTH }, (_, i) => i % 10);

type DigitCell = { kind: "digit"; key: string; digit: number };
type CommaCell = { kind: "comma"; key: string };
type Cell = DigitCell | CommaCell;

/**
 * Splits a formatted number into cells keyed by place value from the right, so
 * the units cell always stays the units cell even when the digit count changes
 * (e.g. $999 → $1,000 keeps 9→0 rolling on the same cells).
 */
function buildCells(formatted: string): Cell[] {
  const cells: Cell[] = [];
  let place = 0;
  for (let i = formatted.length - 1; i >= 0; i--) {
    const ch = formatted[i];
    if (ch >= "0" && ch <= "9") {
      cells.unshift({ kind: "digit", key: `d-${place}`, digit: Number(ch) });
      place++;
    } else if (ch === ",") {
      cells.unshift({ kind: "comma", key: `c-${place}` });
    }
  }
  return cells;
}

/**
 * A single odometer digit. Its strip holds repeated 0-9 rows; the tick is a
 * continuous step count that always advances in the direction of the price
 * change (up when the price rises, down when it falls), wrapping seamlessly
 * from 9→0 and 0→9.
 */
function RollingDigit({
  digit,
  direction,
}: {
  digit: number;
  direction: -1 | 0 | 1;
}) {
  // Start in the middle copy (tick 10..19) so we can roll both ways.
  const [tick, setTick] = useState(() => 10 + digit);
  // One-frame flag that disables the transition while we re-centre the strip.
  const [snap, setSnap] = useState(false);
  const prevDigit = useRef(digit);

  useEffect(() => {
    if (digit === prevDigit.current) return;
    const old = prevDigit.current;
    prevDigit.current = digit;
    // Rising prices roll upward through the strip; falling prices roll downward.
    const delta =
      direction >= 0
        ? (digit - old + 10) % 10
        : -((old - digit + 10) % 10);
    if (delta !== 0) setTick((t) => t + delta);
  }, [digit, direction]);

  useEffect(() => {
    if (!snap) return;
    const frame = requestAnimationFrame(() => setSnap(false));
    return () => cancelAnimationFrame(frame);
  }, [snap]);

  const handleTransitionEnd = (event: TransitionEvent<HTMLSpanElement>) => {
    if (event.propertyName !== "transform") return;
    // A full 10-row wrap shows the same digit in the next copy; jump there
    // without animating so the tick stays in the middle of the strip (10..19).
    setTick((t) => 10 + (((t % 10) + 10) % 10));
    setSnap(true);
  };

  return (
    <span
      className="digit-enter relative inline-block h-[1.15em] w-[0.62em] shrink-0 overflow-hidden align-bottom"
      style={{ lineHeight: STEP }}
      aria-hidden="true"
    >
      <span
        className={cn(
          "absolute inset-x-0 top-0 flex flex-col items-center will-change-transform",
          "transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          snap && "transition-none",
        )}
        style={{ transform: `translateY(${-tick * STEP}em)` }}
        onTransitionEnd={handleTransitionEnd}
      >
        {STRIP_DIGITS.map((d, index) => (
          <span
            key={index}
            className="flex h-[1.15em] w-full items-center justify-center"
            style={{ lineHeight: STEP }}
          >
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Animated money counter. Digits roll like an odometer: upward when the value
 * increases, downward when it decreases. Respects `prefers-reduced-motion`.
 */
export function RollingNumber({
  value,
  prefix = "$",
  className,
}: {
  value: number;
  prefix?: string;
  className?: string;
}) {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  const formatted = Math.abs(rounded).toLocaleString("en-US");
  const cells = buildCells(formatted);

  // Track the previous value and the direction of change in state (the React
  // "adjust state when a prop changes" pattern) so render stays pure.
  const [prevValue, setPrevValue] = useState(rounded);
  const [direction, setDirection] = useState<-1 | 0 | 1>(0);
  if (rounded !== prevValue) {
    setPrevValue(rounded);
    setDirection(rounded > prevValue ? 1 : -1);
  }

  return (
    <span className={cn("inline-flex items-center whitespace-nowrap tabular-nums", className)} style={{ lineHeight: 1 }}>
      {/* Readable value for assistive tech; the odometer below is decorative. */}
      <span className="sr-only">{`${rounded < 0 ? "-" : ""}${prefix}${formatted}`}</span>
      <span aria-hidden="true" className="inline-flex items-center">
        {rounded < 0 && (
          <span className="digit-enter inline-flex h-[1.15em] items-center" style={{ lineHeight: STEP }}>
            −
          </span>
        )}
        {prefix && (
          <span className="inline-flex h-[1.15em] items-center" style={{ lineHeight: STEP }}>
            {prefix}
          </span>
        )}
        {cells.map((cell) =>
          cell.kind === "digit" ? (
            <RollingDigit key={cell.key} digit={cell.digit} direction={direction} />
          ) : (
            <span
              key={cell.key}
              aria-hidden="true"
              className="digit-enter inline-flex h-[1.15em] w-[0.28em] items-center justify-center"
              style={{ lineHeight: STEP }}
            >
              ,
            </span>
          ),
        )}
      </span>
    </span>
  );
}
