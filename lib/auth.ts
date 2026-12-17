import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import PocketBase, { type RecordModel } from "pocketbase";

export const AUTH_COOKIE = "pb_auth";
export const OAUTH_COOKIE = "pb_oauth";

export function getPocketBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_POCKETBASE_URL ??
    process.env.POCKETBASE_URL ??
    "http://127.0.0.1:8090"
  );
}

export function getAuthToken() {
  return cookies().then((store) => store.get(AUTH_COOKIE)?.value ?? "");
}

/** Server-side auth: verifies the token against PocketBase and returns the user. */
export async function getCurrentUser() {
  const token = await getAuthToken();
  if (!token) return null;

  const pb = new PocketBase(getPocketBaseUrl());
  pb.authStore.save(token, null);
  try {
    const result = await pb.collection("users").authRefresh();
    return result.record;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<RecordModel> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
