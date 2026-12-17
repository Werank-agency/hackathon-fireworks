import { providerById, type Provider } from "@/lib/providers";
import { cn } from "@/lib/utils";

/** Small illustrative marketplace mark — a coloured tile with the brand initial. */
export function ProviderMark({
  provider,
  size = "sm",
  className,
}: {
  provider: Provider | string;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const p = typeof provider === "string" ? providerById(provider) : provider;
  if (!p) return null;
  const dims =
    size === "xs"
      ? "size-4 text-[9px]"
      : size === "md"
        ? "size-7 text-xs"
        : "size-5 text-[10px]";
  return (
    <span
      aria-hidden="true"
      title={p.name}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-[5px] font-display font-bold text-white shadow-[0_1px_2px_rgb(43_33_27/0.2)]",
        dims,
        className,
      )}
      style={{ backgroundColor: p.color }}
    >
      {p.mark}
    </span>
  );
}

export function ProviderLabel({
  provider,
  className,
}: {
  provider: Provider | string;
  className?: string;
}) {
  const p = typeof provider === "string" ? providerById(provider) : provider;
  if (!p) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <ProviderMark provider={p} size="xs" />
      <span className="text-[10px] font-semibold tracking-[0.02em] text-ink/50">
        {p.name}
      </span>
    </span>
  );
}
