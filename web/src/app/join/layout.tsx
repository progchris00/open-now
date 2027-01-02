"use client";

/**
 * UI51-1 / UI52-1: Join stands on its own like sign-in (no app navigation), on
 * a blurred photo of a sari-sari store and its rider (taken from Openow's own
 * photos, blurred so no sign can be read) under a deep green wash.
 * UI86-1: the rider sign-up (/join/rider) brings its own split frame.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";


export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (usePathname() === "/join/rider") return children;
  return (
    <div data-app="rider" className={`relative isolate flex min-h-dvh flex-col bg-[#0b2e1f]!`}>
      {/* A solid deep green under the photo, so text stays readable before (or without) the image. */}
      <div aria-hidden="true" data-join-bg="" className="fixed inset-0 z-0 bg-[#0b2e1f] bg-[url(/bg/join.webp)] bg-cover bg-center">
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b2e1f]/90 via-[#0e3d27]/85 to-[#0b2e1f]/95" />
      </div>
      <header className="relative z-10 px-5 pt-6 md:px-10">
        <Link href="/" aria-label="Openow home" className="inline-block rounded-control py-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
        </Link>
      </header>
      <main id="content" className="relative z-10 grid flex-1 place-items-center px-4 py-8">
        {children}
      </main>
      <footer className="relative z-10 px-5 pb-6 text-center text-sm text-white/75">© Openow 2027</footer>
    </div>
  );
}
