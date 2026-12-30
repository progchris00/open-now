/**
 * UI38-2: sign-in stands on its own, with no app navigation before signing
 * in, and the rider look for everyone. UI63: set up like the delivery and
 * ride apps. A green canvas with the photo behind it; on phones the photo
 * fills the top and a white sheet rises from the bottom; on desktop one card
 * sits in the middle.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { riderFontClass } from "@/app/rider/fonts";

export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <div data-app="rider" className={`${riderFontClass} relative isolate flex min-h-dvh flex-col bg-brand-strong`}>
      <div data-signin-photo="" aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[42vh] overflow-hidden lg:inset-0 lg:h-auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- a decorative edited photo */}
        <img src="/bg/join.webp" alt="" decoding="async" className="size-full object-cover object-[50%_30%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-strong/10 via-brand-strong/40 to-brand-strong lg:bg-brand-strong/85" />
      </div>

      <div className="flex flex-1 flex-col pt-[30vh] lg:items-center lg:justify-center lg:px-6 lg:py-12">
        <div
          data-signin-sheet=""
          className="flex flex-1 flex-col rounded-t-[2rem] bg-surface px-6 pt-7 pb-6 shadow-raised lg:w-full lg:max-w-[28rem] lg:flex-none lg:rounded-[2rem] lg:p-9"
        >
          <header>
            <Link href="/" aria-label="Openow home" className="inline-block rounded-control py-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
              <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
            </Link>
          </header>
          <main id="content" className="mt-6 grid flex-1 content-start">
            {children}
          </main>
          <footer className="mt-8 text-center text-sm text-muted lg:hidden">© Openow 2027</footer>
        </div>
        <p aria-hidden="true" className="mt-6 hidden text-sm text-on-night/80 lg:block">
          © Openow 2027
        </p>
      </div>
    </div>
  );
}
