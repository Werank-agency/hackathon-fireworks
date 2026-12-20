import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, OAUTH_COOKIE } from "@/lib/auth";
import { publicOrigin } from "@/lib/request-origin";

export async function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/", publicOrigin(request)));
  response.cookies.delete(AUTH_COOKIE);
  response.cookies.delete(OAUTH_COOKIE);
  return response;
}
