"use client";

/**
 * UI51-1: Join stands on its own like sign-in (no app navigation).
 * UI86-1: the rider sign-up (/join/rider) brings its own split frame.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (usePathname() === "/join/rider") return children;
  // UI87-2: the plain canvas with the logo; the page itself carries the choice.
  return (
    <div data-app="rider" className="flex min-h-dvh flex-col bg-canvas caret-brand selection:bg-brand-soft">
      <header className="px-6 pt-6 sm:px-10">
        <Link href="/" aria-label="Openow home" className="inline-block rounded-control py-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
        </Link>
      </header>
      <main id="content" className="grid flex-1 justify-items-center px-6 py-8 sm:px-10 lg:py-12">
        {children}
      </main>
      <footer className="px-6 pb-6 text-sm text-muted sm:px-10">© Openow 2027</footer>
    </div>
  );
}
