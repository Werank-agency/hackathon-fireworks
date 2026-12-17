import { NextRequest, NextResponse } from "next/server";
import PocketBase from "pocketbase";
import { OAUTH_COOKIE, getPocketBaseUrl } from "@/lib/auth";

/** Starts the PocketBase Google OAuth2 flow (PKCE + state + verifier cookie). */
export async function GET(request: NextRequest) {
  const pb = new PocketBase(getPocketBaseUrl());

  try {
    const methods = await pb.collection("users").listAuthMethods();
    const provider = methods.oauth2.providers.find((p) => p.name === "google");

    if (!methods.oauth2.enabled || !provider) {
      return NextResponse.redirect(new URL("/login?error=oauth", request.url));
    }

    const redirectUrl = new URL("/auth/callback", request.url).toString();
    const target = new URL(provider.authURL);
    target.searchParams.set("redirect_uri", redirectUrl);

    const response = NextResponse.redirect(target);
    response.cookies.set(
      OAUTH_COOKIE,
      JSON.stringify({
        state: provider.state,
        verifier: provider.codeVerifier,
        redirectUrl,
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 600,
      },
    );
    return response;
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth", request.url));
  }
}
