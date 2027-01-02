/**
 * UI86-1: the entry pages' frame (sign-in, rider sign-up). Desktop: a split
 * screen, the photo in an inset rounded panel on the left with the light
 * logo, one line and three short facts over a deep green fade; the form in a
 * centred column on the plain canvas on the right. Phones: the photo band on
 * top with the logo, and the form sheet rising over it.
 * A solid deep green sits under the photo, so text stays readable without it.
 */
import Link from "next/link";
import type { ReactNode } from "react";

type Props = {
  photo: string;
  line: string;
  facts: string[];
  children: ReactNode;
  /** Where the photo's subject sits, as object-position. */
  focus?: string;
};

export function AuthSplit({ photo, line, facts, children, focus = "object-[50%_30%]" }: Props) {
  return (
    <div
      data-app="rider"
      className="relative isolate grid min-h-dvh grid-rows-[auto_1fr] bg-[#0b2a1d] lg:grid-cols-[minmax(0,1.1fr)_minmax(28rem,1fr)] lg:grid-rows-1 lg:bg-canvas"
    >
      <header
        data-signin-photo=""
        className="relative h-[34vh] min-h-48 overflow-hidden bg-[#0b2a1d] lg:sticky lg:top-3 lg:m-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-[2rem]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a decorative edited photo */}
        <img src={photo} alt="" decoding="async" className={`absolute inset-0 size-full object-cover ${focus}`} />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0b2a1d]/50 via-transparent to-[#0b2a1d]/70 lg:from-[#0b2a1d]/45 lg:via-[#0b2a1d]/5 lg:to-[#0b2a1d]/95"
        />
        <Link href="/" aria-label="Openow home" className="absolute top-5 left-5 rounded-control py-1 lg:top-8 lg:left-9">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="Openow" width={130} height={28} className="h-7 w-auto lg:h-8" />
        </Link>
        <div className="absolute inset-x-9 bottom-9 hidden gap-5 lg:grid">
          <p className="font-[family-name:var(--font-display)] max-w-[16ch] text-[2.5rem] leading-[1.05] font-extrabold tracking-tight text-balance text-white">
            {line}
          </p>
          <ul className="flex flex-wrap gap-2">
            {facts.map((fact) => (
              <li key={fact} className="rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white backdrop-blur-sm">
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div
        data-signin-sheet=""
        className="relative -mt-8 flex flex-col rounded-t-[2rem] bg-surface px-6 pt-8 pb-6 lg:mt-0 lg:rounded-none lg:bg-canvas lg:px-12 lg:py-10"
      >
        <main id="content" className="mx-auto grid w-full max-w-[24rem] flex-1 content-start lg:content-center">
          {children}
        </main>
        <footer className="mx-auto mt-10 w-full max-w-[24rem] text-center text-sm text-muted lg:text-left">© Openow 2027</footer>
      </div>
    </div>
  );
}
