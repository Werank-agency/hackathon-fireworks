import Link from "next/link";
import { Plane } from "lucide-react";

const footerLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#budget", label: "Try the demo" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-ink/[0.07] bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <Link
            href="#top"
            className="focus-ring inline-flex items-center gap-2.5 rounded-md font-display text-xl font-bold tracking-tight text-ink"
          >
            <span
              aria-hidden="true"
              className="grid size-6 place-items-center rounded-md bg-terracotta text-white"
            >
              <Plane className="size-3.5 -rotate-45" />
            </span>
            doable<span className="text-terracotta">.</span>
          </Link>
          <p className="mt-1.5 text-sm text-ink/60">
            Everyone deserves a break. Let&rsquo;s make it Doable.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {footerLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="focus-ring rounded-md text-xs font-semibold tracking-[0.12em] text-ink/60 uppercase transition-colors hover:text-terracotta-deep"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="border-t border-ink/[0.07]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-5 py-5 text-xs text-ink/60 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 doable. All rights reserved.</p>
          <p>Sample prices are for illustration only.</p>
        </div>
      </div>
    </footer>
  );
}
