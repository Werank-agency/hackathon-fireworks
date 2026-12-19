import type { Metadata } from "next";
import { Suspense } from "react";
import type { RecordModel } from "pocketbase";
import { getAuthToken, requireUser } from "@/lib/auth";
import { loadBookings } from "@/lib/booking-store";
import { loadJourneys } from "@/lib/journey-store";
import { ChatWorkspace } from "@/components/dashboard/chat-workspace";

export const metadata: Metadata = {
  title: "Your journeys — Doablely",
};

// This route always reads the auth cookie; skip prerender validation.
export const instant = false;

function toDashboardUser(user: RecordModel) {
  const name = user.name?.trim() || user.email?.split("@")[0] || "traveller";
  const avatar = typeof user.avatar === "string" && user.avatar ? user.avatar : null;
  return {
    id: user.id,
    name,
    email: user.email ?? "",
    avatarUrl: avatar,
  };
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const user = await requireUser();
  const token = await getAuthToken();
  const [journeys, bookings] = await Promise.all([
    loadJourneys(token, user.id),
    loadBookings(token, user.id),
  ]);

  return (
    <ChatWorkspace
      user={toDashboardUser(user)}
      initialJourneys={journeys}
      initialBookings={bookings}
    />
  );
}

function DashboardFallback() {
  return (
    <main className="grid h-screen place-items-center bg-cream">
      <div className="flex flex-col items-center gap-3 text-ink/50">
        <span
          aria-hidden="true"
          className="size-5 animate-spin rounded-full border-2 border-ink/20 border-t-lagoon"
        />
        <p className="text-xs font-medium tracking-[0.14em] uppercase">
          Opening your workspace
        </p>
      </div>
    </main>
  );
}
