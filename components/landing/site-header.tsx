import Link from "next/link";
import { BrandMark } from "@/components/auth/brand-logo";
import { buttonVariants } from "@/components/ui/button";

const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#budget", label: "Try the demo" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="#top"
          className="focus-ring flex items-center gap-2.5 rounded-md font-display text-[1.3rem] font-semibold tracking-[-0.03em] text-ink"
        >
          <BrandMark className="size-7 shrink-0 text-ink-950" />
          <span className="leading-none">
            doable<span className="text-lagoon-600">.</span>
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

        <Link
          href="/login"
          className={buttonVariants({
            className:
              "h-9 rounded-lg bg-lagoon px-4 text-xs font-semibold tracking-[0.08em] text-white uppercase hover:bg-lagoon-deep focus-visible:ring-lagoon focus-visible:ring-offset-white",
          })}
        >
          Try doable
        </Link>
      </div>
    </header>
  );
}
