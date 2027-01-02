"use client";

/**
 * UI88: Join Openow as three doors into one town. Three tall photo panels
 * (the customer, the shop, the rider) in a radio group; the chosen door opens
 * wide in colour with its copy and link, the other two stay narrow and grey.
 * Choosing glides the grid tracks (globals.css "UI88" block). Arrow keys move.
 * The link sits beside the radio button, never inside it.
 */
import { Check } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

import { setJoinRole } from "./joinRole";

type Way = { verb: string; who: string; blurb: string; bullets: string[]; cta: string; href: string; picture: string; focus: string };

const WAYS: Way[] = [
  {
    verb: msg("Order"),
    who: msg("as a customer"),
    blurb: msg("Order from the shops in your town."),
    bullets: [msg("Food, groceries and more from local shops"), msg("Pay cash at the door, or online"), msg("Follow your rider live on the map")],
    cta: msg("Start ordering"),
    // Browse first; sign-in comes at checkout.
    href: "/",
    // UI67: stock photo, Mizuno K on Pexels (free licence); the receipt is blurred.
    picture: "/bg/card-customer.webp",
    // UI88: the crop keeps the face in a narrow door.
    focus: "object-[30%_18%]",
  },
  {
    verb: msg("Sell"),
    who: msg("as a shop"),
    blurb: msg("Put your shop in front of nearby customers."),
    bullets: [msg("List your shop and products"), msg("Say each morning if you're open"), msg("Riders pay you in cash when they pick up")],
    cta: msg("Open your shop"),
    href: "/merchant",
    // UI67: stock photo, Ketut Subiyanto on Pexels (free licence); the apron logo is blurred.
    picture: "/bg/card-merchant.webp",
    // UI88: the crop keeps the face in a narrow door.
    focus: "object-[64%_30%]",
  },
  {
    verb: msg("Deliver"),
    who: msg("as a rider"),
    blurb: msg("Deliver in your town, on your own time."),
    bullets: [msg("Keep your whole delivery fee"), msg("Go online only when you want"), msg("No end-of-day cash handover")],
    cta: msg("Start delivering"),
    href: "/join/rider",
    // UI67: stock photo, Roman Odintsov on Pexels (free licence).
    picture: "/bg/card-rider.webp",
    // UI88: the crop keeps the face in a narrow door.
    focus: "object-[74%_40%]",
  },
];

export function JoinScreen() {
  const t = useT();
  const [chosen, setChosen] = useState(0);
  // UI96: the header's Sign in follows the open door.
  useEffect(() => {
    setJoinRole(chosen);
  }, [chosen]);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = (chosen + by + WAYS.length) % WAYS.length;
    setChosen(next);
    radios.current[next]?.focus();
  };

  return (
    <div className="grid w-full max-w-[84rem] content-start gap-7 sm:gap-9">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <h1 className="max-w-[13ch] font-[family-name:var(--font-display)] text-[clamp(2.5rem,6vw,4.75rem)] leading-[0.98] font-extrabold tracking-[-0.03em] text-balance text-ink">
          {t("How will you use Openow?")}
        </h1>
        <p className="text-[1.0625rem] text-muted sm:pb-2">{t("You only need your mobile number.")}</p>
      </div>

      <div role="radiogroup" aria-label={t("I want to")} data-doors="" data-open={chosen} onKeyDown={onKey} className="m-stagger grid gap-3">
        {WAYS.map((way, index) => {
          const on = index === chosen;
          return (
            <div
              key={way.verb}
              data-door=""
              data-door-open={on ? "" : undefined}
              className="relative isolate min-h-0 min-w-0 overflow-hidden rounded-[28px] bg-[#123826]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- an edited stock photo */}
              <img
                data-door-photo=""
                src={way.picture}
                alt=""
                width={1920}
                height={1200}
                decoding="async"
                className={cn("absolute inset-0 -z-10 size-full object-cover", way.focus)}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(6_26_18/0.95)_0%,rgb(6_26_18/0.7)_46%,rgb(6_26_18/0.05)_80%)]"
              />
              <button
                ref={(el) => {
                  radios.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${t(way.verb)}, ${t(way.who)}`}
                tabIndex={on ? 0 : -1}
                onClick={() => setChosen(index)}
                className={cn(
                  "absolute inset-0 rounded-[28px] focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-white",
                  on ? "cursor-default" : "cursor-pointer",
                )}
              />
              <div className="pointer-events-none relative flex h-full flex-col justify-end p-5 sm:p-7 md:p-4 lg:p-9">
                {on ? (
                  <div data-door-copy="" className="grid max-w-[34rem] gap-4">
                    <p className="flex items-center gap-2 text-[0.9375rem] text-white/80">
                      <span aria-hidden="true" className="size-2 rounded-full bg-sodium" />
                      {t(way.who)[0].toUpperCase() + t(way.who).slice(1)}
                    </p>
                    <div className="grid gap-2">
                      <h2 className="font-[family-name:var(--font-display)] text-[clamp(2.5rem,5vw,4rem)] leading-[0.95] font-extrabold tracking-[-0.03em] whitespace-nowrap text-white">
                        {t(way.verb)}
                      </h2>
                      <p className="text-[1.0625rem] text-white/85 sm:text-[1.1875rem]">{t(way.blurb)}</p>
                    </div>
                    <ul className="grid gap-2">
                      {way.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2.5 text-[0.9375rem] text-white/85">
                          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sodium" strokeWidth={3} />
                          {t(bullet)}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={way.href}
                      className="m-press pointer-events-auto mt-1 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-white px-8 py-2.5 text-center leading-tight text-[1.0625rem] font-bold text-[#0b2a1d] transition-colors duration-150 hover:bg-[#e3f1e8] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white sm:w-fit"
                    >
                      {t(way.cta)}
                    </Link>
                  </div>
                ) : (
                  <div aria-hidden="true" className="grid gap-0.5">
                    <span
                      data-door-verb=""
                      className="font-[family-name:var(--font-display)] text-[1.5rem] leading-none font-extrabold tracking-[-0.02em] whitespace-nowrap text-white md:text-[clamp(1rem,1.9vw,2rem)]"
                    >
                      {t(way.verb)}
                    </span>
                    <span className="text-sm text-white/75">{t(way.who)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
