import Link from "next/link";
import { Plane } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#budget", label: "Try the demo" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-ink/[0.07] bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="#top"
          className="focus-ring flex items-center gap-2.5 rounded-md font-display text-xl font-bold tracking-tight text-ink"
        >
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-md bg-terracotta text-white"
          >
            <Plane className="size-3.5 -rotate-45" />
          </span>
          doable<span className="text-terracotta">.</span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 md:flex"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="focus-ring rounded-md text-xs font-semibold tracking-[0.12em] text-ink/60 uppercase transition-colors hover:text-terracotta-deep"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <Link
          href="/login"
          className={buttonVariants({
            className:
              "h-9 rounded-lg bg-terracotta px-4 text-xs font-semibold tracking-[0.08em] text-white uppercase hover:bg-terracotta-deep focus-visible:ring-terracotta focus-visible:ring-offset-white",
          })}
        >
          Try doable
        </Link>
      </div>
    </header>
  );
}
