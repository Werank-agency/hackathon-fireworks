import { NextRequest, NextResponse } from "next/server";

const NOMINATIM_UA = "doablely-travel-demo/1.0 (demo@doablely.com)";

/**
 * Server-side Nominatim reverse geocode for map pin → street address.
 */
export async function GET(request: NextRequest) {
  const lat = request.nextUrl.searchParams.get("lat");
  const lng = request.nextUrl.searchParams.get("lng");
  const zoom = request.nextUrl.searchParams.get("zoom") ?? "18";

  const latNum = Number.parseFloat(lat ?? "");
  const lngNum = Number.parseFloat(lng ?? "");
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", zoom);
    url.searchParams.set("lat", String(latNum));
    url.searchParams.set("lon", String(lngNum));

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": NOMINATIM_UA,
      },
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Reverse geocode failed" }, { status: 502 });
    }
    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Reverse geocode failed" }, { status: 502 });
  }
}
