/**
 * UI38-2: sign-in stands on its own: the logo, the form, nothing else. No app
 * navigation before signing in. The rider look (UI41: Road-ready palette and
 * Plus Jakarta Sans) for everyone, since customers, shops and riders share it.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { riderFontClass } from "@/app/rider/fonts";

export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <div data-app="rider" className={`${riderFontClass} flex min-h-dvh flex-col bg-canvas`}>
      <header className="px-5 pt-6 md:px-10">
        <Link href="/" aria-label="Openow home" className="inline-block rounded-control py-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
        </Link>
      </header>
      <main id="content" className="grid flex-1 place-items-center px-4 py-8">
        {children}
      </main>
      <footer className="px-5 pb-6 text-center text-sm text-muted">© Openow, Kalibo, Aklan</footer>
    </div>
  );
}
