"use client";

/**
 * UI65: the rider app when signed out, set up like the driver apps' welcome:
 * a rider on the road, one question, three true facts, and two actions within
 * thumb reach. Sign in comes back to the page they opened. UI66: the photo is a
 * sharp stock photo (Roman Odintsov, Pexels, free licence), cropped, with the
 * bike's badge blurred.
 */
import { Clock, MapPin, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const FACTS = [
  { icon: MapPin, text: "Offers near you" },
  { icon: Clock, text: "Go online when you want" },
  { icon: Wallet, text: "Earnings and cash in one place" },
];

export function RiderWelcome() {
  const path = usePathname() || "/rider";
  return (
    <section className="relative isolate mx-auto flex min-h-[calc(100dvh-10rem)] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] bg-night text-on-night">
      {/* eslint-disable-next-line @next/next/no-img-element -- a decorative edited photo */}
      <img src="/bg/rider-welcome.webp" alt="" decoding="async" className="absolute inset-x-0 top-0 -z-10 h-[62%] w-full object-cover object-[50%_35%]" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-night/10 via-night/30 via-40% to-night to-62%" />

      <p className="m-5 self-start rounded-full bg-night/60 px-3 py-1 text-sm font-semibold backdrop-blur-sm">For riders</p>

      <div className="mt-auto grid gap-5 p-6 sm:p-8">
        <div className="grid gap-2">
          <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight">Ready to ride?</h1>
          <p className="text-on-night/85">Sign in with your mobile number to see offers near you and start delivering.</p>
        </div>
        <ul className="grid gap-2.5">
          {FACTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 font-semibold">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-on-night/15">
                <Icon aria-hidden="true" className="size-[1.125rem]" />
              </span>
              {text}
            </li>
          ))}
        </ul>
        <div className="grid gap-3 pt-1">
          <Link
            href={`/sign-in?next=${encodeURIComponent(path)}`}
            className="flex min-h-14 items-center justify-center rounded-control bg-sodium text-lg font-bold text-on-sodium hover:brightness-105"
          >
            Sign in
          </Link>
          <Link
            href="/rider/sign-up"
            className="flex min-h-14 items-center justify-center rounded-control border-2 border-on-night/70 font-bold hover:bg-on-night/10"
          >
            Become a rider
          </Link>
        </div>
      </div>
    </section>
  );
}
