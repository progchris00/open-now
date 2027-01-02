"use client";

/**
 * UI87-2: an "I want to" chooser: three large choices (Order, Sell,
 * Deliver) as a radio group, and one panel showing the chosen way (photo,
 * benefits, the link to start). Arrow keys move between choices.
 * UI51-1: Join Openow. Three ways in (UI86-2: rows beside a title column): a
 * picture, who it's for, what you get, and one link to that sign-up. The
 * whole card is the link's target; the link text names the action.
 */
import { Bike, Check, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Way = { verb: string; who: string; title: string; blurb: string; bullets: string[]; cta: string; href: string; picture: string };

const WAYS: Way[] = [
  {
    verb: "Order",
    who: "as a customer",
    title: "Be our Customer",
    blurb: "Order from the shops in your town.",
    bullets: ["Food, groceries and more from local shops", "Pay cash at the door, or online", "Follow your rider live on the map"],
    cta: "Start ordering",
    href: "/sign-in?next=/",
    // UI67: stock photo, Mizuno K on Pexels (free licence); the receipt is blurred.
    picture: "/bg/card-customer.webp",
  },
  {
    verb: "Sell",
    who: "as a shop",
    title: "Be our Merchant",
    blurb: "Put your shop in front of nearby customers.",
    bullets: ["List your shop and products", "Say each morning if you're open", "Riders pay you in cash when they pick up"],
    cta: "Open your shop",
    href: "/merchant",
    // UI67: stock photo, Ketut Subiyanto on Pexels (free licence); the apron logo is blurred.
    picture: "/bg/card-merchant.webp",
  },
  {
    verb: "Deliver",
    who: "as a rider",
    title: "Be our Rider",
    blurb: "Deliver in your town, on your own time.",
    bullets: ["Keep your whole delivery fee", "Go online only when you want", "No end-of-day cash handover"],
    cta: "Start delivering",
    href: "/join/rider",
    // UI67: stock photo, Roman Odintsov on Pexels (free licence).
    picture: "/bg/card-rider.webp",
  },
];

const ICONS = [ShoppingBag, Store, Bike];

export function JoinScreen() {
  const [chosen, setChosen] = useState(0);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const way = WAYS[chosen];

  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = (chosen + by + WAYS.length) % WAYS.length;
    setChosen(next);
    radios.current[next]?.focus();
  };

  return (
    <div className="grid w-full max-w-6xl gap-8 lg:gap-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="text-[2.25rem] leading-[1.05] font-extrabold tracking-tight sm:text-[3rem]">Join Openow</h1>
          <p className="max-w-lg text-[1.0625rem] text-muted">Pick how you want to use Openow. You only need your mobile number.</p>
        </div>
        <p className="text-[0.9375rem] text-muted">
          Already on Openow?{" "}
          <Link href="/sign-in" className="font-semibold text-brand underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
        <div role="radiogroup" aria-label="I want to" onKeyDown={onKey} className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:content-start lg:gap-3">
          {WAYS.map((item, index) => {
            const Icon = ICONS[index];
            const on = index === chosen;
            return (
              <button
                key={item.verb}
                ref={(el) => {
                  radios.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                onClick={() => setChosen(index)}
                className={cn(
                  "grid justify-items-start gap-2 rounded-card border-2 p-3 text-left transition-colors duration-150 sm:p-4 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-x-4 lg:px-5 lg:py-4",
                  on ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-brand/40",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("grid size-10 place-items-center rounded-full lg:row-span-2", on ? "bg-brand text-white" : "bg-canvas text-brand")}
                >
                  <Icon className="size-5" />
                </span>
                <span className="font-[family-name:var(--font-display)] text-[1.375rem] leading-none font-extrabold sm:text-[1.75rem]">{item.verb}</span>
                <span className="text-sm text-muted max-sm:sr-only lg:col-start-2">{item.who}</span>
              </button>
            );
          })}
        </div>

        <article key={way.verb} className="m-fade grid overflow-hidden rounded-card bg-surface shadow-raised md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative aspect-[16/10] bg-night md:aspect-auto md:min-h-[24rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- an edited stock photo */}
            <img src={way.picture} alt="" width={960} height={600} className="absolute inset-0 size-full object-cover" />
          </div>
          <div className="flex flex-col gap-5 p-6 sm:p-8">
            <div className="grid gap-1.5">
              <h2 className="text-[1.75rem] leading-tight font-extrabold">{way.title}</h2>
              <p className="text-[1.0625rem] text-muted">{way.blurb}</p>
            </div>
            <ul className="grid gap-3">
              {way.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  {bullet}
                </li>
              ))}
            </ul>
            <Link href={way.href} className={buttonVariants({ size: "lg", className: "mt-auto w-full sm:w-fit sm:px-10" })}>
              {way.cta}
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
