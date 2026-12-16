import { Sparkles } from "lucide-react";
import { BreakToken, DoableToken } from "@/components/landing/hero-tokens";
import {
  PalmSticker,
  SparkleSticker,
  SuitcaseSticker,
} from "@/components/landing/hero-stickers";
import { TripBuilder } from "@/components/landing/trip-builder";

export function Hero() {
  return (
    <section id="top" className="hero-glow relative overflow-hidden">
      {/* Floating sticker tiles — decorative, hidden on smaller screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden min-[1200px]:block"
      >
        <div className="sticker-float absolute top-36 left-[5%] size-24 rounded-[1.75rem] border-4 border-white bg-sage-mist p-4 shadow-[0_18px_40px_-18px_rgb(43_33_27/0.35)] [--sticker-rotate:-10deg]">
          <PalmSticker className="size-full" />
        </div>
        <div className="sticker-float absolute top-24 right-[5%] size-20 rounded-[1.5rem] border-4 border-white bg-sand p-3.5 shadow-[0_18px_40px_-18px_rgb(43_33_27/0.35)] [--sticker-rotate:11deg] [animation-delay:-1.6s]">
          <SuitcaseSticker className="size-full" />
        </div>
        <div className="sticker-float absolute top-[19rem] left-[8%] text-honey [--sticker-rotate:-14deg] [animation-delay:-2.8s]">
          <SparkleSticker className="size-9 drop-shadow-[0_4px_8px_rgb(217_154_43/0.4)]" />
        </div>
        <div className="sticker-float absolute top-[17.5rem] right-[8%] text-terracotta [--sticker-rotate:16deg] [animation-delay:-0.8s]">
          <SparkleSticker className="size-7 drop-shadow-[0_4px_8px_rgb(180_71_31/0.35)]" />
        </div>
      </div>

      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-5 pt-20 pb-20 text-center sm:px-8 lg:pt-24 lg:pb-24">
        <p className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-ink/10 bg-white px-1.5 py-1 pr-3.5 text-xs text-ink/70 shadow-[0_1px_2px_rgb(43_33_27/0.04)]">
          <span className="inline-flex items-center gap-1 rounded-full bg-terracotta px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
            <Sparkles aria-hidden="true" className="size-3" />
            Fireworks Buildathon
          </span>
          Proudly built end-to-end with the Fireworks API
        </p>

        <h1 className="mt-8 max-w-5xl font-display text-[clamp(2.3rem,7vw,5.2rem)] leading-[1.14] font-bold tracking-[-0.035em] text-ink">
          <span className="block">Everyone deserves</span>
          <span className="block">
            a <BreakToken />.
          </span>
          <span className="block">
            Let&rsquo;s make it <DoableToken />
            <span className="text-terracotta">.</span>
          </span>
        </h1>

        <p className="mt-7 max-w-2xl text-base leading-relaxed font-medium text-ink/70 sm:text-xl sm:leading-relaxed">
          Everyone deserves a chance to get away and make memories. Tell Doable
          your <strong className="font-semibold text-ink">budget</strong>, and
          our AI will plan a trip that fits, so you can enjoy the break you
          deserve without worrying about the cost.
        </p>

        <a
          href="#examples"
          className="focus-ring mt-8 rounded-md text-xs font-semibold tracking-[0.12em] text-ink/60 uppercase transition-colors hover:text-terracotta-deep"
        >
          See sample trips
        </a>

        <TripBuilder />
      </div>
    </section>
  );
}
