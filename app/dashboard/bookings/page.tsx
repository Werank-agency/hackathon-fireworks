import type { Metadata } from "next";
import { Suspense } from "react";
import { getAuthToken, requireUser } from "@/lib/auth";
import { loadBookings } from "@/lib/booking-store";
import { BookingsPage } from "@/components/dashboard/bookings-page";

export const metadata: Metadata = {
  title: "Your bookings — Doablely",
};

export const instant = false;

export default function DashboardBookingsPage() {
  return (
    <Suspense fallback={<BookingsFallback />}>
      <BookingsContent />
    </Suspense>
  );
}

async function BookingsContent() {
  const user = await requireUser();
  const token = await getAuthToken();
  const bookings = await loadBookings(token, user.id);
  return <BookingsPage bookings={bookings} />;
}

function BookingsFallback() {
  return (
    <main className="grid h-screen place-items-center bg-cream">
      <div className="flex flex-col items-center gap-3 text-ink/50">
        <span
          aria-hidden="true"
          className="size-5 animate-spin rounded-full border-2 border-ink/20 border-t-lagoon"
        />
        <p className="text-xs font-medium tracking-[0.14em] uppercase">
          Opening your bookings
        </p>
      </div>
    </main>
  );
}
