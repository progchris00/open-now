/**
 * UI51-1: Join Openow. Three ways in (UI86-2: rows beside a title column): a
 * picture, who it's for, what you get, and one link to that sign-up. The
 * whole card is the link's target; the link text names the action.
 */
import { Check } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

type Way = { title: string; blurb: string; bullets: string[]; cta: string; href: string; picture: string };

const WAYS: Way[] = [
  {
    title: "Be our Customer",
    blurb: "Order from the shops in your town.",
    bullets: ["Food, groceries and more from local shops", "Pay cash at the door, or online", "Follow your rider live on the map"],
    cta: "Start ordering",
    href: "/sign-in?next=/",
    // UI67: stock photo, Mizuno K on Pexels (free licence); the receipt is blurred.
    picture: "/bg/card-customer.webp",
  },
  {
    title: "Be our Merchant",
    blurb: "Put your shop in front of nearby customers.",
    bullets: ["List your shop and products", "Say each morning if you're open", "Riders pay you in cash when they pick up"],
    cta: "Open your shop",
    href: "/merchant",
    // UI67: stock photo, Ketut Subiyanto on Pexels (free licence); the apron logo is blurred.
    picture: "/bg/card-merchant.webp",
  },
  {
    title: "Be our Rider",
    blurb: "Deliver in your town, on your own time.",
    bullets: ["Keep your whole delivery fee", "Go online only when you want", "No end-of-day cash handover"],
    cta: "Start delivering",
    href: "/join/rider",
    // UI67: stock photo, Roman Odintsov on Pexels (free licence).
    picture: "/bg/card-rider.webp",
  },
];

export function JoinScreen() {
  return (
    // UI86-2: a title column on the left (sticky on desktop) and the three ways as rows.
    <div data-join-layout="" className="grid w-full max-w-6xl gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <div data-join-intro="" className="grid gap-3 lg:sticky lg:top-10 lg:pt-4">
        <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight text-balance text-white sm:text-[3rem]">Join Openow</h1>
        <p className="max-w-md text-[1.0625rem] text-white/85">Pick how you want to use Openow. You only need your mobile number.</p>
        <p className="text-[0.9375rem] text-white/85 lg:mt-4">
          Already on Openow?{" "}
          <Link href="/sign-in" className="font-semibold text-white underline underline-offset-2">
            Sign in
          </Link>
        </p>
      </div>
      <ul aria-label="Ways to join" className="grid gap-5">
        {WAYS.map((way) => (
          <li key={way.title} className="flex">
            <article className="group relative flex w-full flex-col overflow-hidden rounded-card bg-surface shadow-raised focus-within:ring-3 focus-within:ring-focus/50 sm:flex-row">
              <div data-join-photo="" className="relative aspect-[16/9] shrink-0 overflow-hidden bg-night sm:aspect-auto sm:w-[15rem] lg:w-[17rem]">
                {/* eslint-disable-next-line @next/next/no-img-element -- an edited stock photo */}
                <img
                  src={way.picture}
                  alt=""
                  width={960}
                  height={600}
                  className="absolute inset-0 size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0b2a1d]/90 via-[#0b2a1d]/20 to-transparent" />
                <h2 className="absolute inset-x-4 bottom-3 text-xl font-extrabold text-white">{way.title}</h2>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
                <p className="font-semibold text-ink">{way.blurb}</p>
                <ul className="grid gap-2.5">
                  {way.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5 text-[0.9375rem]">
                      <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                      {bullet}
                    </li>
                  ))}
                </ul>
                <Link
                  href={way.href}
                  className={buttonVariants({
                    size: "lg",
                    className: "mt-auto w-full after:absolute after:inset-0 after:content-[''] focus-visible:outline-none sm:w-fit sm:px-8",
                  })}
                >
                  {way.cta}
                </Link>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
