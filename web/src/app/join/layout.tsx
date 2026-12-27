/**
 * UI51-1 / UI52-1: Join stands on its own like sign-in (no app navigation), on
 * a drawn town street (UI53: recreated from Openow's reference photos, never the
 * photos themselves) under a deep green wash.
 */
import Link from "next/link";

import { riderFontClass } from "@/app/rider/fonts";

export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div data-app="rider" className={`${riderFontClass} relative isolate flex min-h-dvh flex-col bg-[#0b2e1f]!`}>
      {/* A solid deep green under the art, so text stays readable before (or without) the image. */}
      <div aria-hidden="true" data-join-bg="" className="fixed inset-0 z-0 bg-[#0b2e1f] bg-[url(/bg/join-street.svg)] bg-cover bg-center">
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
      <footer className="relative z-10 px-5 pb-6 text-center text-sm text-white/75">© Openow, Kalibo, Aklan</footer>
    </div>
  );
}
