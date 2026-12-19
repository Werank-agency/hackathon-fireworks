import Link from "next/link";
import { BrandMark } from "@/components/auth/brand-logo";

const footerLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#budget", label: "Try the demo" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <Link
            href="#top"
            className="focus-ring inline-flex items-center gap-2.5 rounded-md font-display text-[1.3rem] font-semibold tracking-[-0.03em] text-ink"
          >
            <BrandMark className="size-7 shrink-0 text-ink-950" />
            <span className="leading-none">
              doablely<span className="text-lagoon-600">.</span>
            </span>
          </Link>
          <p className="mt-1.5 text-sm text-ink-3">
            Everyone deserves a break. Let&rsquo;s make it Doablely.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {footerLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="focus-ring rounded-md text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase transition-colors hover:text-lagoon-deep"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-5 py-5 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 doablely. All rights reserved.</p>
          <p>Sample prices are for illustration only.</p>
        </div>
      </div>
    </footer>
  );
}
