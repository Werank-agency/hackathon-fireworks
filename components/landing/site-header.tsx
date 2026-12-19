import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/auth/brand-logo";
import { buttonVariants } from "@/components/ui/button";

const navLinks = [{ href: "#how-it-works", label: "How it works" }];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-8">
        <Link
          href="#top"
          className="focus-ring flex items-center gap-2.5 rounded-md font-display text-[1.3rem] font-semibold tracking-[-0.03em] text-ink"
        >
          <BrandMark className="size-7 shrink-0 text-ink-950" />
          <span className="leading-none">
            doablely<span className="text-lagoon-600">.</span>
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 md:flex"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="focus-ring rounded-md text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase transition-colors hover:text-lagoon-deep"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <span className="relative isolate inline-flex shrink-0">
          {/* Breathing teal halo behind the CTA */}
          <span
            aria-hidden="true"
            className="nav-cta-halo pointer-events-none absolute -inset-1.5 z-0 rounded-2xl"
          />
          <Link
            href="/login"
            className={buttonVariants({
              className:
                "nav-cta-surface group relative z-10 h-9 gap-1.5 overflow-hidden rounded-lg px-3 text-[11px] font-semibold tracking-[0.04em] whitespace-nowrap text-white uppercase shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_1px_2px_rgb(8_63_56/0.35),0_5px_14px_-6px_rgb(11_126_108/0.7)] transition-[transform,box-shadow,filter] duration-200 ease-out hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.34),0_2px_4px_rgb(8_63_56/0.35),0_10px_24px_-6px_rgb(14_156_132/0.8)] active:translate-y-px active:brightness-95 focus-visible:ring-lagoon focus-visible:ring-offset-white sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.08em]",
            })}
          >
            {/* Sweeping light sheen */}
            <span
              aria-hidden="true"
              className="nav-cta-sheen pointer-events-none absolute top-0 left-0 h-full w-1/3 bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.38),transparent)]"
            />
            {/* Live pulse dot */}
            <span
              aria-hidden="true"
              className="relative hidden size-1.5 shrink-0 sm:inline-flex"
            >
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-lagoon-200 opacity-80" />
              <span className="relative inline-flex size-1.5 rounded-full bg-lagoon-100 shadow-[0_0_6px_rgb(168_234_218/0.9)]" />
            </span>
            <span className="relative">Try the real app live</span>
            <ArrowRight
              aria-hidden="true"
              className="relative hidden size-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5 sm:block"
            />
          </Link>
        </span>
      </div>
    </header>
  );
}
