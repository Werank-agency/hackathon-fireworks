"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  CocktailSticker,
  CoffeeSticker,
  PalmSticker,
  PlaneSticker,
  SuitcaseSticker,
} from "@/components/landing/hero-stickers";

const BREAK_OPTIONS = [
  { word: "break", Sticker: CocktailSticker },
  { word: "pause", Sticker: CoffeeSticker },
  { word: "escape", Sticker: SuitcaseSticker },
  { word: "unwind", Sticker: PalmSticker },
] as const;

/** Word + sticker swap speed (snappy on purpose — the hero should feel alive immediately). */
const WORD_TRANSITION = { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };
const STICKER_TRANSITION = { type: "spring" as const, stiffness: 520, damping: 24 };
/** First swap happens quickly after mount, then settles into a calm loop. */
const FIRST_SWAP_MS = 750;
const LOOP_MS = 2400;

/**
 * Pill geometry, in em of the headline. The pill slab and sticker are centered
 * on the optical middle of the glyphs (the baseline sits ~0.87em down a 1.14em
 * line box, so the optical center is ~0.045em above the line-box center).
 */
const PILL_SLAB =
  "absolute inset-x-0 top-1/2 -z-10 h-[1.1em] -translate-y-[calc(50%+0.045em)] rounded-full";
const STICKER_WRAP =
  "pointer-events-none absolute top-1/2 left-[0.1em] inline-flex size-[0.92em] -translate-y-[calc(50%+0.045em)] items-center justify-center";
/** The artwork is larger than its window so it pops past the pill edge like a sticker. */
const STICKER_ART = "size-[1.24em]";
const TOKEN_PADDING = "pr-[0.34em] pl-[1.3em]";

/**
 * Inline pill token whose sticker + word cycle through break synonyms.
 * The word sets the box size and baseline; the slab and sticker are layered
 * behind/left of it so the sticker can pop slightly past the pill edge.
 */
export function BreakToken() {
  const reduce = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const swapsRef = useRef(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setTimeout(
      () => {
        swapsRef.current += 1;
        setIndex((i) => (i + 1) % BREAK_OPTIONS.length);
      },
      swapsRef.current === 0 ? FIRST_SWAP_MS : LOOP_MS,
    );
    return () => window.clearTimeout(id);
  }, [index, reduce]);

  const current = BREAK_OPTIONS[index];
  const next = BREAK_OPTIONS[(index + 1) % BREAK_OPTIONS.length];
  const Sticker = current.Sticker;

  return (
    <motion.button
      type="button"
      onClick={() => {
        swapsRef.current += 1;
        setIndex((i) => (i + 1) % BREAK_OPTIONS.length);
      }}
      aria-label={`${current.word}. Show ${next.word}`}
      whileTap={reduce ? undefined : { scale: 0.95 }}
      className={`focus-ring group relative isolate inline-grid cursor-pointer grid-cols-1 items-center rounded-full align-baseline text-white ${TOKEN_PADDING}`}
    >
      <span
        aria-hidden="true"
        className={`${PILL_SLAB} bg-ink shadow-[0_0.07em_0_rgb(43_33_27/0.24),0_0.32em_0.65em_-0.2em_rgb(43_33_27/0.5)] transition-colors group-hover:bg-[#3b2c24]`}
      />

      <span aria-hidden="true" className={STICKER_WRAP}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={current.word}
            initial={reduce ? false : { rotate: -32, scale: 0.45, opacity: 0 }}
            animate={{ rotate: -8, scale: 1, opacity: 1 }}
            exit={reduce ? undefined : { rotate: 28, scale: 0.45, opacity: 0 }}
            transition={STICKER_TRANSITION}
            className={`inline-grid shrink-0 place-items-center ${STICKER_ART}`}
          >
            <Sticker className="size-full drop-shadow-[0_0.03em_0.04em_rgb(0_0_0/0.3)]" />
          </motion.span>
        </AnimatePresence>
      </span>

      {/* Word layer — all synonyms share one grid cell so the pill keeps a
          stable width (no reflow of the headline) while words roll through. */}
      <span className="col-start-1 row-start-1 inline-grid grid-cols-1 overflow-hidden whitespace-nowrap">
        {BREAK_OPTIONS.map((option) => (
          <span
            key={option.word}
            aria-hidden="true"
            className="invisible col-start-1 row-start-1"
          >
            {option.word}
          </span>
        ))}
        <span className="relative col-start-1 row-start-1 inline-flex justify-center overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={current.word}
              initial={reduce ? false : { y: "0.55em", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? undefined : { y: "-0.55em", opacity: 0 }}
              transition={WORD_TRANSITION}
              className="inline-block whitespace-nowrap"
            >
              {current.word}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </motion.button>
  );
}

/** Brand pill token with a plane sticker that gently bobs. */
export function DoableToken() {
  const reduce = useReducedMotion() ?? false;

  return (
    <span
      className={`relative isolate inline-grid grid-cols-1 items-center rounded-full align-baseline text-white ${TOKEN_PADDING}`}
    >
      <span
        aria-hidden="true"
        className={`${PILL_SLAB} bg-terracotta shadow-[0_0.07em_0_rgb(143_55_23/0.45),0_0.32em_0.65em_-0.2em_rgb(143_55_23/0.55)]`}
      />
      <span aria-hidden="true" className={STICKER_WRAP}>
        <motion.span
          animate={
            reduce ? undefined : { rotate: [-10, -2, -10], scale: [1, 1.07, 1] }
          }
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className={`inline-grid shrink-0 place-items-center ${STICKER_ART}`}
        >
          <PlaneSticker className="size-full drop-shadow-[0_0.03em_0.04em_rgb(0_0_0/0.25)]" />
        </motion.span>
      </span>
      <span className="col-start-1 row-start-1 whitespace-nowrap">Doable</span>
    </span>
  );
}
