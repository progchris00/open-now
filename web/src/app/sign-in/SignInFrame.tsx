/**
 * UI38-2: sign-in stands on its own, with no app navigation before signing
 * in, and the rider look for everyone. UI62: a split layout. The edited photo
 * is a panel on the left on desktop and a band on top on phones; the form sits
 * on the surface beside it (desktop) or on a sheet over it (phone).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { riderFontClass } from "@/app/rider/fonts";

const ROLES = ["Order food", "Run a shop", "Deliver with us"];

export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <div data-app="rider" className={`${riderFontClass} flex min-h-dvh flex-col bg-canvas lg:flex-row lg:gap-0 lg:p-3`}>
      <aside
        aria-label="About Openow"
        data-signin-photo=""
        className="relative h-[min(32vh,15rem)] shrink-0 overflow-hidden bg-night lg:h-auto lg:w-[55%] lg:rounded-[1.75rem]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a decorative edited photo, sized by its panel */}
        <img src="/bg/join.webp" alt="" decoding="async" fetchPriority="high" className="absolute inset-0 size-full object-cover object-[50%_30%]" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 hidden gap-4 p-10 text-on-night lg:grid xl:p-12">
          <p className="max-w-[18ch] text-[2.5rem] leading-[1.1] font-extrabold tracking-tight xl:text-5xl">Food, shops and rides in Kalibo, open now.</p>
          <ul className="flex flex-wrap gap-2">
            {ROLES.map((role) => (
              <li key={role} className="rounded-full bg-on-night/15 px-4 py-1.5 font-semibold backdrop-blur-sm">
                {role}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="relative -mt-6 flex flex-1 flex-col rounded-t-[1.75rem] bg-surface lg:mt-0 lg:rounded-none lg:bg-canvas">
        <header className="px-5 pt-6 md:px-10 lg:pt-8">
          <Link href="/" aria-label="Openow home" className="inline-block rounded-control py-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
            <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
          </Link>
        </header>
        <main id="content" className="grid flex-1 place-items-center px-5 py-8 md:px-10">
          {children}
        </main>
        <footer className="px-5 pb-6 text-center text-sm text-muted">© Openow, Kalibo, Aklan</footer>
      </div>
    </div>
  );
}
