"use client";

/**
 * UI87-1: the entry pages' frame (sign-in for customers, shops and riders;
 * the rider sign-up). The idea: you join Openow with your mobile number and
 * Openow texts you a code, so the page shows that text arriving. A message
 * thread on an ink-green stage echoes the number as it is typed ("To: +63
 * …") and, once the code is sent, shows Openow's own message with the digits
 * masked (never a real or fake code). The stage is decorative (aria-hidden):
 * the form already says everything.
 *
 * The code form (CodeForm.tsx) is not this file's: it is read only through
 * input events on the "Mobile number" field and the appearance of the code
 * boxes ([data-otp-digit]), and styled only from here.
 */
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { msg, richText } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { LanguageSwitch } from "@/i18n/LanguageSwitch";
import { cn } from "@/lib/cn";

export type World = "customer" | "merchant" | "rider";

export function worldFor(next: string | null | undefined): World {
  if (next?.startsWith("/rider")) return "rider";
  if (next?.startsWith("/merchant")) return "merchant";
  return "customer";
}

/** The number the way the text is addressed: +63 917 123 4567. */
export function formatTo(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("63")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean);
  return ["+63", ...groups].join(" ");
}

const WORLDS: Record<World, { line: string; other: string; href: string }> = {
  customer: { line: msg("Order from the shops in your town."), other: msg("Signing in as a customer?"), href: "/sign-in?next=/" },
  merchant: { line: msg("Run your shop on Openow."), other: msg("Signing in as a shop?"), href: "/sign-in?next=/merchant" },
  rider: { line: msg("Deliver in your town, on your own time."), other: msg("Signing in as a rider?"), href: "/sign-in?next=/rider" },
};

const STEPS = [msg("Enter your mobile number"), msg("Type the 6-digit code we text you"), msg("You're in")];

/** `embedded`: inside another page's <main> (the shop app), so no second main landmark. */
export function EntryFrame({ world, children, aside, embedded = false }: { world: World; children: ReactNode; aside?: ReactNode; embedded?: boolean }) {
  const t = useT();
  const Main = embedded ? "div" : "main";
  const form = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const [sent, setSent] = useState(false);

  // The code boxes appear once the text is sent (and go if the number is changed).
  useEffect(() => {
    const root = form.current;
    if (!root) return;
    // I18N-2: by attribute, not the (translated) label.
    const check = () => setSent(!!root.querySelector("[data-otp-digit]"));
    check();
    const watch = new MutationObserver(check);
    watch.observe(root, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);

  const others = (Object.keys(WORLDS) as World[]).filter((w) => w !== world);
  return (
    <div
      data-app="rider"
      data-world={world}
      className="grid min-h-dvh bg-canvas caret-brand selection:bg-brand-soft lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="flex flex-col px-6 pt-6 pb-8 sm:px-10 lg:px-16 lg:py-10">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" aria-label={t("Openow home")} className="inline-block rounded-control py-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
            <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-7 w-auto" />
          </Link>
          <LanguageSwitch />
        </header>
        <div aria-hidden="true" className="-mx-6 mt-5 bg-[#0b2a1d] px-6 py-5 text-white sm:-mx-10 sm:px-10 lg:hidden">
          <Stage typed={typed} sent={sent} />
        </div>

        <Main
          id={embedded ? undefined : "content"}
          className="mx-auto grid w-full max-w-[26rem] flex-1 content-start gap-6 pt-8 lg:mx-0 lg:content-center lg:pt-0"
        >
          <p className={cn("text-[1.0625rem] font-semibold lg:hidden", world === "rider" ? "text-[#9a5b00]" : "text-brand")}>{t(WORLDS[world].line)}</p>
          {/* The number field reads larger here; the form itself is unchanged. */}
          <div
            ref={form}
            onInput={(event) => {
              const input = event.target as HTMLInputElement;
              if (input.inputMode === "tel") setTyped(input.value);
            }}
            className="[&_input[inputmode=tel]]:text-xl [&_input[inputmode=tel]]:font-semibold [&_input[inputmode=tel]]:tracking-wide"
          >
            {children}
          </div>
          {aside}
          <nav aria-label={t("Other ways to sign in")} className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-sm text-muted">
            {others.map((w) => (
              <Link key={w} href={WORLDS[w].href} className="font-semibold text-ink underline-offset-4 hover:underline">
                {t(WORLDS[w].other)}
              </Link>
            ))}
          </nav>
        </Main>
        <footer className="mx-auto mt-10 w-full max-w-[26rem] text-sm text-muted lg:mx-0">© Openow 2027</footer>
      </div>

      <div data-entry-stage="" aria-hidden="true" className="m-3 hidden place-items-center rounded-[2rem] bg-[#0b2a1d] px-12 py-10 text-white lg:grid">
        <Stage typed={typed} sent={sent} line={t(WORLDS[world].line)} wide />
      </div>
    </div>
  );
}

/** The message thread (and, on desktop, the world's line and the three steps). */
function Stage({ typed, sent, line, wide = false }: { typed: string; sent: boolean; line?: string; wide?: boolean }) {
  const t = useT();
  return (
    <div className={cn("grid w-full gap-8", wide ? "max-w-[28rem]" : "max-w-[26rem]")}>
      {line && <p className="font-[family-name:var(--font-display)] text-[2.75rem] leading-[1.05] font-extrabold tracking-tight text-balance">{line}</p>}
      <div className="grid gap-3 rounded-[1.5rem] bg-white/[0.06] p-4 ring-1 ring-white/10 sm:p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 text-sm">
          <span className="r-num font-semibold">{t("To: {number}", { number: formatTo(typed) })}</span>
          <span className="text-white/60">{t("Messages")}</span>
        </div>
        <div className={cn("grid content-end gap-2", wide ? "min-h-24" : "min-h-14")}>
          {sent ? (
            <div data-code-bubble="" className="m-rise grid max-w-[88%] gap-1 justify-self-start">
              <span className="flex items-center gap-1.5 text-xs text-white/60">
                <span className="size-1.5 rounded-full bg-sodium" />
                {t("Openow, now")}
              </span>
              <p className="rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[0.9375rem] leading-snug text-ink">
                {richText(t("Your Openow code is {code}. It expires in a few minutes."), {
                  code: <span className="r-num font-bold tracking-widest">●●●●●●</span>,
                })}
              </p>
            </div>
          ) : (
            <p className="justify-self-start rounded-2xl rounded-bl-md border border-dashed border-white/25 px-3.5 py-2.5 text-[0.9375rem] text-white/70">
              {t("Openow will text you a code.")}
            </p>
          )}
        </div>
      </div>
      {wide && (
        <ol className="grid gap-4">
          {STEPS.map((step, index) => {
            const current = sent ? index === 1 : index === 0;
            return (
              <li key={step} className={cn("flex items-center gap-3 text-[0.9375rem]", current ? "text-white" : "text-white/60")}>
                <span
                  className={cn(
                    "r-num grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold",
                    current ? "bg-sodium text-[#0b2a1d]" : "ring-1 ring-white/25",
                  )}
                >
                  {index + 1}
                </span>
                {t(step)}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
