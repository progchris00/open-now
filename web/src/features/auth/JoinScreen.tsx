/**
 * UI51-1: Join Openow. Three ways in, side by side on wide screens: a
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
    href: "/rider/sign-up",
    // UI67: stock photo, Roman Odintsov on Pexels (free licence).
    picture: "/bg/card-rider.webp",
  },
];

export function JoinScreen() {
  return (
    <div className="grid w-full max-w-6xl gap-8">
      <div className="grid gap-2 text-center">
        <h1 className="text-[2rem] leading-tight font-extrabold tracking-tight text-white sm:text-[2.5rem]">Join Openow</h1>
        <p className="mx-auto max-w-xl text-[1.0625rem] text-white/85">Pick how you want to use Openow. You only need your mobile number.</p>
      </div>
      <ul aria-label="Ways to join" className="grid gap-5 lg:grid-cols-3">
        {WAYS.map((way) => (
          <li key={way.title} className="flex">
            <article className="group relative flex w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-raised transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:shadow-lg focus-within:ring-3 focus-within:ring-focus/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <div className="aspect-[16/10] overflow-hidden bg-night">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small static illustration */}
                <img
                  src={way.picture}
                  alt=""
                  width={960}
                  height={600}
                  className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
                <div className="grid gap-1">
                  <h2 className="text-xl font-extrabold">{way.title}</h2>
                  <p className="text-muted">{way.blurb}</p>
                </div>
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
                    className: "mt-auto w-full after:absolute after:inset-0 after:content-[''] focus-visible:outline-none",
                  })}
                >
                  {way.cta}
                </Link>
              </div>
            </article>
          </li>
        ))}
      </ul>
      <p className="text-center text-sm text-white/85">
        Already on Openow?{" "}
        <Link href="/sign-in" className="font-semibold text-white underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </div>
  );
}
