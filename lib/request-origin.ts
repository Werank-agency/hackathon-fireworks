import type { NextRequest } from "next/server";

/**
 * Public origin of the incoming request (e.g. "https://doablely.com").
 *
 * Behind a reverse proxy (Traefik/Dokploy, Cloudflare, etc.) the Next.js
 * standalone server builds `request.url` from its bind hostname (0.0.0.0:3000),
 * so redirects would point at the container instead of the public site.
 * Prefer the forwarded host/proto headers, falling back to Host, then nextUrl.
 */
export function publicOrigin(request: NextRequest): string {
  const header = (name: string) =>
    request.headers.get(name)?.split(",")[0]?.trim() || "";

  const host = header("x-forwarded-host") || header("host");
  const proto =
    header("x-forwarded-proto") ||
    (request.nextUrl.protocol.replace(":", "") || "https");

  if (!host) return request.nextUrl.origin;
  return `${proto}://${host}`;
}
