"use client";

/**
 * UI51-1: Join stands on its own like sign-in (no app navigation).
 * UI86-1: the rider sign-up (/join/rider) brings its own frame.
 * UI88: the ink stage for the three doors; Sign in in the header.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (usePathname() === "/join/rider") return children;
  return (
    <div data-join-stage="" className="flex min-h-dvh flex-col bg-[#0b2a1d] text-white caret-white [color-scheme:dark] selection:bg-white/25">
      <header className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-10 sm:pt-7">
        <Link
          href="/"
          aria-label="Openow home"
          className="inline-block rounded-control py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
        </Link>
        <p className="text-[0.9375rem] text-white/75">
          <span className="max-sm:sr-only">Already on Openow? </span>
          <Link
            href="/sign-in"
            className="rounded-sm font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Sign in
          </Link>
        </p>
      </header>
      <main id="content" className="grid flex-1 justify-items-center px-4 py-8 sm:px-10 lg:py-10">
        {children}
      </main>
      <footer className="px-5 pb-6 text-sm text-white/60 sm:px-10">© Openow 2027</footer>
    </div>
  );
}
