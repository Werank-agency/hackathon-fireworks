import { ArrowUpRight } from "lucide-react";
import { BreakToken, DoableToken } from "@/components/landing/hero-tokens";
import {
  FireworksMark,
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
        <div className="sticker-float absolute top-24 right-[5%] size-20 rounded-[1.5rem] border-4 border-white bg-sand p-3.5 shadow-[0_18px_40px_-18px_rgb(43_33_27/0.35)] [--sticker-rotate:11deg] [animation-delay:-1.2s]">
          <SuitcaseSticker className="size-full" />
        </div>
        <div className="sticker-float absolute top-[19rem] left-[8%] text-honey [--sticker-rotate:-14deg] [animation-delay:-2.2s]">
          <SparkleSticker className="size-9 drop-shadow-[0_4px_8px_rgb(217_154_43/0.4)]" />
        </div>
        <div className="sticker-float absolute top-[17.5rem] right-[8%] text-terracotta [--sticker-rotate:16deg] [animation-delay:-0.6s]">
          <SparkleSticker className="size-7 drop-shadow-[0_4px_8px_rgb(180_71_31/0.35)]" />
        </div>
      </div>

      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-5 pt-20 pb-20 text-center sm:px-8 lg:pt-24 lg:pb-24">
        {/* Commemorative award badge — Fireworks purple "bloom" shades only */}
        <div className="relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-[linear-gradient(115deg,#280016_0%,#451234_52%,#610a45_100%)] py-1 pr-3.5 pl-1 text-left shadow-[0_1px_0_rgb(255_192_231/0.16)_inset,0_0_0_1px_#7a155c,0_10px_24px_-12px_rgb(40_0_22/0.65)]">
          <span
            aria-hidden="true"
            className="award-sheen pointer-events-none absolute top-0 left-[-40%] h-full w-1/4 bg-[linear-gradient(90deg,transparent,rgb(255_192_231/0.2),transparent)]"
          />
          <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-[#ffe4f3] text-[#280016] shadow-[0_0_0_1.5px_#a71e7e,0_2px_6px_rgb(0_0_0/0.4)]">
            <FireworksMark className="h-[0.85rem] w-auto" />
          </span>
          <span className="relative flex flex-col gap-[1px]">
            <span className="font-display text-[10px] leading-none font-bold tracking-[0.18em] text-[#ffc0e7] uppercase">
              Fireworks Buildathon
            </span>
            <span className="text-[11px] leading-tight font-medium text-[#f0acd6]">
              Proudly built end-to-end with the{" "}
              <a
                href="https://fireworks.ai/"
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring group/link inline-flex items-center gap-0.5 rounded-sm font-semibold text-[#ffe4f3] underline decoration-[#e94bb4] decoration-2 underline-offset-[3px] transition-colors hover:text-[#f776c7] hover:decoration-[#f776c7] focus-visible:ring-[#f776c7] focus-visible:ring-offset-[#451234]"
              >
                Fireworks API
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3 transition-transform duration-200 group-hover/link:-translate-y-px group-hover/link:translate-x-px"
                />
              </a>
            </span>
          </span>
        </div>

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
