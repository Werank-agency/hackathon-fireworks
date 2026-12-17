"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function GoogleButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        setLoading(true);
        router.push("/auth/google");
      }}
      disabled={loading}
      className="focus-ring inline-flex h-12 w-full items-center justify-center gap-3 rounded-lg bg-ink text-sm font-semibold text-white shadow-[0_8px_20px_-10px_rgb(43_33_27/0.55)] transition-colors hover:bg-[#3a2c24] disabled:cursor-wait disabled:opacity-70"
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
        />
      ) : (
        <svg
          aria-hidden="true"
          className="size-4.5 shrink-0"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            fill="#4285F4"
            d="M23.5 12.27c0-.85-.08-1.66-.23-2.44H12v4.62h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.8z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.44 1.14-4.08 1.14-3.13 0-5.79-2.11-6.74-4.96H1.26v3.09A11.99 11.99 0 0 0 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.26 14.27a7.17 7.17 0 0 1 0-4.58V6.6H1.26a12.02 12.02 0 0 0 0 10.74l4-3.07z"
          />
          <path
            fill="#EA4335"
            d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.2 15.23 0 12 0 7.31 0 3.26 2.74 1.26 6.6l4 3.07C6.21 6.89 8.87 4.77 12 4.77z"
          />
        </svg>
      )}
      {loading ? "Redirecting to Google…" : "Continue with Google"}
    </button>
  );
}
