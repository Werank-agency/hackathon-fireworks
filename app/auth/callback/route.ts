import { NextRequest, NextResponse } from "next/server";
import PocketBase from "pocketbase";
import { AUTH_COOKIE, OAUTH_COOKIE, getPocketBaseUrl } from "@/lib/auth";
import { publicOrigin } from "@/lib/request-origin";

type OAuthState = {
  state: string;
  verifier: string;
  redirectUrl: string;
};

function parseOAuthState(value: string | undefined): OAuthState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<OAuthState>;
    if (
      typeof parsed.state === "string" &&
      typeof parsed.verifier === "string" &&
      typeof parsed.redirectUrl === "string"
    ) {
      return parsed as OAuthState;
    }
  } catch {
    // Ignore malformed cookies.
  }
  return null;
}

/** Completes the PocketBase Google OAuth2 flow and sets the auth cookie. */
export async function GET(request: NextRequest) {
  const oauth = parseOAuthState(request.cookies.get(OAUTH_COOKIE)?.value);
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const origin = publicOrigin(request);

  const redirectToLogin = (error: string) =>
    NextResponse.redirect(new URL(`/login?error=${error}`, origin));

  if (!oauth || !code || !state) return redirectToLogin("oauth");
  if (state !== oauth.state) return redirectToLogin("state");

  const pb = new PocketBase(getPocketBaseUrl());
  try {
    const result = await pb.collection("users").authWithOAuth2Code(
      "google",
      code,
      oauth.verifier,
      oauth.redirectUrl,
      { name: "", avatarURL: "", createData: {} },
    );

    if (!pb.authStore.isValid || !result.token) {
      return redirectToLogin("oauth");
    }

    const response = NextResponse.redirect(new URL("/dashboard", origin));
    response.cookies.set(AUTH_COOKIE, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 5,
    });
    response.cookies.delete(OAUTH_COOKIE);
    return response;
  } catch {
    return redirectToLogin("oauth");
  }
}
