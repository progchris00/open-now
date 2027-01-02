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
      <JoinFooter />
    </div>
  );
}

const WAYS_IN = [
  ["Order as a customer", "/sign-in?next=/"],
  ["Sell as a shop", "/merchant"],
  ["Deliver as a rider", "/join/rider"],
];
const ACCOUNT = [
  ["Sign in", "/sign-in"],
  ["Privacy notice", "/privacy"],
];

const footLink =
  "rounded-sm text-white/75 underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

/** UI88-2: the brand and its line, the ways in, account links, then the copyright. */
function JoinFooter() {
  return (
    <footer className="mt-6 px-5 sm:px-10">
      <div className="mx-auto grid max-w-[84rem] gap-10 border-t border-white/10 pt-10 pb-8 md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-16">
        <div className="grid content-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="" width={112} height={24} className="h-6 w-auto justify-self-start" />
          <p className="max-w-[22rem] text-[0.9375rem] text-white/75">Order from the shops in your town.</p>
        </div>
        {(
          [
            ["Use Openow", WAYS_IN],
            ["Account", ACCOUNT],
          ] as const
        ).map(([title, links]) => (
          <nav key={title} aria-label={title} className="grid content-start gap-3">
            <p className="text-[0.9375rem] font-semibold text-white">{title}</p>
            <ul className="grid gap-2.5 text-[0.9375rem]">
              {links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className={footLink}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="mx-auto max-w-[84rem] border-t border-white/10 py-6 text-sm text-white/60">© Openow 2027</p>
    </footer>
  );
}
