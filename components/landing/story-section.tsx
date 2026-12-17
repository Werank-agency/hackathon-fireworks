"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { StoryCanvas } from "@/components/landing/story-canvas";
import {
  STEP_TARGETS,
  clamp01,
  sceneWeights,
  smoothstep,
} from "@/lib/story-timeline";

const FEATURES = [
  {
    number: "01",
    title: "Set your budget",
    copy: "Type the total you can spend on the whole trip. No spreadsheets, no guessing.",
    accent: "text-terracotta",
    blocks: ["bg-terracotta", "bg-terracotta/35", "bg-terracotta/35", "bg-terracotta/35"],
  },
  {
    number: "02",
    title: "We scan the market",
    copy: "Flights, stays, taxis and experiences that fit your number get pulled into one place.",
    accent: "text-sage",
    blocks: ["bg-sage", "bg-sage/35", "bg-sage/35", "bg-sage/35"],
  },
  {
    number: "03",
    title: "One clear total",
    copy: "Compare every option with the full cost in plain sight, then book what works for you.",
    accent: "text-terracotta-deep",
    blocks: ["bg-terracotta", "bg-terracotta/35", "bg-terracotta/35", "bg-terracotta/35"],
  },
];

const HEADLINE_WORDS = [
  { text: "Set", italic: false },
  { text: "a", italic: false },
  { text: "number.", italic: false },
  { text: "See", italic: false },
  { text: "the", italic: false },
  { text: "whole", italic: true },
  { text: "trip", italic: true },
  { text: "before", italic: false },
  { text: "you", italic: false },
  { text: "book.", italic: false },
];

export function StorySection() {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = section.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const next =
        total > 0 ? clamp01(-rect.top / total) : rect.top < 0 ? 1 : 0;
      const rounded = Math.round(next * 500) / 500;
      setProgress((prev) => (Math.abs(prev - rounded) < 0.002 ? prev : rounded));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const goToStep = useCallback(
    (index: number) => {
      const section = sectionRef.current;
      if (!section) return;
      const total = section.offsetHeight - window.innerHeight;
      if (total <= 0) return;
      const target = section.offsetTop + total * STEP_TARGETS[index];
      window.scrollTo({
        top: target,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [reducedMotion],
  );

  const p = reducedMotion ? 1 : progress;
  const [w1, w2, w3] = sceneWeights(p);
  const activeStep = reducedMotion ? 2 : w3 > 0.5 ? 2 : w2 > 0.5 ? 1 : 0;

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      aria-labelledby="story-title"
      className="relative h-[300svh] scroll-mt-16 border-t border-ink/[0.07] bg-white lg:h-[310svh]"
    >
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] items-center overflow-hidden lg:top-0 lg:h-svh">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-y-5 px-5 py-5 sm:gap-y-6 sm:px-8 sm:py-8 lg:grid-cols-[1fr_1.04fr] lg:gap-x-12 lg:py-16">
          {/* Art column — on top on mobile, right on desktop */}
          <div className="order-1 h-[38svh] max-h-[21rem] min-h-[190px] w-full sm:h-[42svh] sm:max-h-[24rem] lg:order-2 lg:h-[60svh] lg:max-h-none">
            <StoryCanvas progress={p} reducedMotion={reducedMotion} />
          </div>

          {/* Copy column */}
          <div className="order-2 lg:order-1">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-terracotta-deep uppercase">
              How it works
            </p>

            <h2
              id="story-title"
              className="display-tight mt-3 max-w-xl font-display text-[clamp(1.7rem,3.6vw,3.5rem)] font-semibold text-ink sm:mt-4"
            >
              <span className="sr-only">
                Set a number. See the whole trip before you book.
              </span>
              <span aria-hidden="true">
                {HEADLINE_WORDS.map((word, index) => {
                  const start = (index / HEADLINE_WORDS.length) * 0.5;
                  const local = smoothstep((p - start) / 0.12);
                  const opacity = reducedMotion ? 1 : 0.14 + 0.86 * local;
                  return (
                    <span
                      key={`${word.text}-${index}`}
                      className={
                        word.italic
                          ? "inline font-sans font-medium tracking-[-0.02em] text-terracotta italic"
                          : "inline"
                      }
                      style={{
                        opacity,
                        transition: "opacity 160ms linear",
                      }}
                    >
                      {word.text}{" "}
                    </span>
                  );
                })}
              </span>
            </h2>

            <ul className="mt-4 flex max-w-md flex-col gap-1 sm:mt-7 sm:gap-2">
              {FEATURES.map((feature, index) => {
                const weight = reducedMotion
                  ? 1
                  : [w1, w2, w3][index] ?? 0;
                const isActive = index === activeStep;
                const opacity = reducedMotion ? 1 : 0.38 + 0.62 * weight;
                return (
                  <li key={feature.number}>
                    <button
                      type="button"
                      onClick={() => goToStep(index)}
                      aria-current={isActive ? "step" : undefined}
                      className="focus-ring group flex w-full cursor-pointer items-start gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-cream sm:gap-4 sm:px-3 sm:py-2.5"
                      style={{
                        opacity,
                        transition: "opacity 220ms ease-out",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 grid size-3.5 shrink-0 grid-cols-2 gap-px"
                      >
                        {feature.blocks.map((tone, blockIndex) => (
                          <span
                            key={blockIndex}
                            className={`rounded-[1px] ${tone}`}
                          />
                        ))}
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-baseline gap-x-2.5">
                          <span
                            className={`font-display text-xs font-semibold tracking-[0.08em] ${feature.accent}`}
                          >
                            {feature.number}
                          </span>
                          <span className="font-display text-lg font-semibold text-ink sm:text-xl">
                            {feature.title}
                          </span>
                        </span>
                        <span className="mt-0.5 block max-w-sm text-[13px] leading-snug text-ink/60 sm:mt-1 sm:text-sm sm:leading-relaxed">
                          {feature.copy}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
