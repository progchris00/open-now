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

/** UI88-3: grouped by who you are, as delivery apps do; every link is a real route. */
const COLUMNS: [string, [string, string][]][] = [
  [
    "For customers",
    [
      ["Start ordering", "/sign-in?next=/"],
      ["Your orders", "/orders"],
    ],
  ],
  [
    "For shops",
    [
      ["Open your shop", "/merchant"],
      ["Shop sign-in", "/sign-in?next=/merchant"],
    ],
  ],
  [
    "For riders",
    [
      ["Start delivering", "/join/rider"],
      ["Rider sign-in", "/sign-in?next=/rider"],
    ],
  ],
  [
    "Openow",
    [
      ["Sign in", "/sign-in"],
      ["Privacy notice", "/privacy"],
    ],
  ],
];

const footLink =
  "rounded-sm text-white/85 underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

/**
 * UI88-3: a full-width Openow-green band that rises from the ink stage
 * (rounded top): the logo and line, a column per audience, the legal row.
 */
function JoinFooter() {
  return (
    <footer className="mt-10 rounded-t-[28px] bg-[#176b46] px-5 text-white sm:px-10">
      <div className="mx-auto grid max-w-[84rem] gap-10 pt-12 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16 lg:pt-16">
        <div className="grid content-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="" width={150} height={32} className="h-8 w-auto justify-self-start" />
          <p className="max-w-[20rem] font-[family-name:var(--font-display)] text-[1.375rem] leading-snug font-bold">Order from the shops in your town.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-4">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title} className="grid content-start gap-3">
              <p className="font-semibold">{title}</p>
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
      </div>
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-3 border-t border-white/20 py-6 text-sm text-white/85">
        <p>© Openow 2027</p>
        <p>Pay cash on delivery, or online.</p>
      </div>
    </footer>
  );
}
