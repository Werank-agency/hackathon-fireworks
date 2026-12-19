import Link from "next/link";

/**
 * Doablely brand mark — a rounded "trip tile" with a folded route and a check
 * flag: a journey that fits. Drawn in the two-hue Deep Lagoon system
 * (ink + teal), so it reads clearly on both light and dark surfaces.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
      {/* Route: a rising path with a stop dot */}
      <path
        d="M8.5 21.5c2.4 0 3.4-2.6 4.2-5 1-3 2.3-5.5 5.3-5.5 1.6 0 2.6.8 3.4 1.9"
        fill="none"
        stroke="var(--lagoon-300)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="9" cy="21.5" r="2" fill="var(--lagoon-300)" />
      {/* Check flag: "it fits" */}
      <path
        d="M18.4 20.8l2.3 2.3 4.4-4.9"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`focus-ring inline-flex items-center gap-2.5 rounded-md font-display text-[1.3rem] font-semibold tracking-[-0.03em] text-ink ${className}`}
    >
      <BrandMark className="size-7 shrink-0 text-ink-950" />
      <span className="leading-none">
        doablely<span className="text-lagoon-600">.</span>
      </span>
    </Link>
  );
}
