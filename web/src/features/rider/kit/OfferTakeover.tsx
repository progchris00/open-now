"use client";

/**
 * UI41-2: a new offer interrupts whatever tab the rider is on. Phone: a
 * full-screen sheet; desktop: a centred dialog over a scrim. The fee is the
 * biggest thing on it; the cash needed is amber; Accept is the larger,
 * green button under the thumb. The phone vibrates once per offer. When
 * the countdown ends the offer simply goes (the server declines it).
 * UI84-4: the sheet rises on phones (pops on desktop), the route reads as
 * two stops on a line, and Accept is held (HoldToAccept), never tapped.
 */
import { useEffect, useId, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { type Offer, useAnswerOffer, useCurrentOffer, useRiderMe, useRiderTask } from "@/api/rider";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { HoldToAccept } from "./HoldToAccept";

function useSecondsLeft(until: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
}

/** The time left as a ring that empties; the text says the same for screen readers. */
export function CountdownRing({ left, total }: { left: number; total: number }) {
  const r = 26;
  const length = 2 * Math.PI * r;
  const share = total > 0 ? Math.min(1, left / total) : 0;
  return (
    <div className="relative size-16 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-line" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - share)}
          className={cn(left <= 15 ? "stroke-danger" : "stroke-sodium", "motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000")}
        />
      </svg>
      <span className="r-num absolute inset-0 grid place-content-center text-base font-extrabold">{left > 99 ? `${Math.ceil(left / 60)}m` : left}</span>
    </div>
  );
}

function OfferSheet({ offer }: { offer: Offer }) {
  const answer = useAnswerOffer();
  const left = useSecondsLeft(offer.expires_at);
  const [total] = useState(() => Math.max(left, 1));
  const heading = useId();
  const accept = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    globalThis.navigator?.vibrate?.([200, 100, 200]);
    accept.current?.focus();
  }, [offer.id]);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className="m-fade fixed inset-0 z-50 grid bg-canvas lg:place-items-center lg:bg-scrim/50 lg:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={heading}
        className="m-sheet lg:m-pop flex min-h-full w-full flex-col gap-6 overflow-y-auto overscroll-contain bg-canvas px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:min-h-0 lg:max-w-md lg:rounded-dock lg:bg-surface lg:p-7 lg:shadow-overlay"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <h2 id={heading} className="text-[1.625rem] leading-tight font-extrabold">
              New delivery
            </h2>
            <p className="r-num text-sm font-semibold text-sodium-ink">{clock} left to accept</p>
          </div>
          <CountdownRing left={left} total={total} />
        </div>

        <div className="grid gap-1">
          <p className="text-sm font-semibold text-muted">You earn</p>
          <p className="r-num text-hero text-brand-strong">{formatPeso(offer.fee)}</p>
        </div>

        {/* UI84-4: pick up and drop off as two stops on one line. */}
        <div className="grid gap-4 rounded-card bg-surface p-5 lg:bg-canvas">
          <ol aria-label="Route" className="relative grid gap-5">
            <span aria-hidden="true" className="absolute top-3 bottom-3 left-[0.4375rem] w-0.5 rounded-full bg-line" />
            <li className="relative grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-3">
              <span aria-hidden="true" className="mt-1 size-4 rounded-full border-4 border-brand bg-surface" />
              <div className="grid gap-0.5">
                <span className="text-sm font-semibold text-muted">Pick up</span>
                <span className="text-[1.0625rem] font-bold">
                  {offer.shop_name}, {offer.pickup_barangay}
                </span>
              </div>
            </li>
            <li className="relative grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-3">
              <span aria-hidden="true" className="mt-1 size-4 rounded-full bg-sodium ring-4 ring-sodium-soft" />
              <div className="grid gap-0.5">
                <span className="text-sm font-semibold text-muted">Drop off</span>
                <span className="text-[1.0625rem] font-bold">{offer.dropoff_barangay || "Customer's address"}</span>
              </div>
            </li>
          </ol>
          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
            <span className="text-sm font-semibold text-muted">Cash you need for the shop</span>
            <span className="r-num text-[1.375rem] font-extrabold whitespace-nowrap text-sodium-ink">{formatPeso(offer.cash_needed)}</span>
          </div>
        </div>

        {answer.isError && (
          <p role="alert" className="font-semibold text-danger">
            {errorMessage(answer.error, "That did not work. Try again.")}
          </p>
        )}

        <div className="mt-auto grid grid-cols-[1fr_2fr] gap-2.5 lg:mt-0">
          <button
            type="button"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ id: offer.id, accept: false })}
            className="min-h-16 rounded-dock border-2 border-line bg-surface text-[1.0625rem] font-bold text-ink hover:border-field disabled:opacity-50"
          >
            Decline
          </button>
          <HoldToAccept
            buttonRef={accept}
            label="Hold to accept"
            disabled={answer.isPending || left === 0}
            onConfirm={() => answer.mutate({ id: offer.id, accept: true })}
          />
        </div>
      </section>
    </div>
  );
}

/** In the shell: only while online with no delivery, so it can appear on any tab. */
export function OfferTakeover() {
  const me = useRiderMe();
  const task = useRiderTask();
  const online = Boolean(me.data?.online) && !task.data?.order;
  const offer = useCurrentOffer(online);
  const current = online ? offer.data?.offer : null;
  return current ? <OfferSheet key={current.id} offer={current} /> : null;
}
