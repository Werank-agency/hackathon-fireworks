import Link from "next/link";
import { Plane } from "lucide-react";

export function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`focus-ring inline-flex items-center gap-2.5 rounded-md font-display text-xl font-bold tracking-tight text-ink ${className}`}
    >
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-md bg-terracotta text-white"
      >
        <Plane className="size-4 -rotate-45" />
      </span>
      doable<span className="text-terracotta">.</span>
    </Link>
  );
}
