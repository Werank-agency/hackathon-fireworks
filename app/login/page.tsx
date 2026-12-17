import type { Metadata } from "next";
import { BrandLogo } from "@/components/auth/brand-logo";
import { GoogleButton } from "@/components/auth/google-button";
import { LoginArt } from "@/components/auth/login-art";

export const metadata: Metadata = {
  title: "Sign in — Doable",
};

// The sign-in wall is request-driven (OAuth error feedback) and not cached.
export const instant = false;

const ERROR_COPY: Record<string, string> = {
  state: "Your sign-in session expired. Please try again.",
  oauth:
    "Google sign-in could not be completed. Please try again or contact us if it keeps failing.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawError = typeof params.error === "string" ? params.error : "";
  const error = ERROR_COPY[rawError];

  return (
    <main className="flex min-h-screen bg-paper text-ink">
      <section className="flex flex-1 items-center justify-center px-6 py-14 sm:px-12 lg:px-16">
        <div className="w-full max-w-[22rem]">
          <BrandLogo />

          <h1 className="mt-14 font-display text-[1.75rem] font-semibold tracking-tight text-ink">
            Welcome back!
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            Sign in with Google to plan your next trip.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-6 rounded-lg border border-terracotta/25 bg-clay px-3.5 py-3 text-xs leading-relaxed text-terracotta-deep"
            >
              {error}
            </p>
          )}

          <div className="mt-9">
            <GoogleButton />
          </div>

          <p className="mt-5 text-xs leading-relaxed text-ink/50">
            We&apos;ll use your Google account only to sign you in. No password
            needed.
          </p>

          <p className="mt-16 text-xs leading-relaxed text-ink/45">
            By continuing, you agree to Doable&apos;s terms and privacy policy.
          </p>
        </div>
      </section>

      <aside
        aria-hidden="true"
        className="hidden w-[46%] border-l border-ink/10 lg:block"
      >
        <LoginArt />
      </aside>
    </main>
  );
}
