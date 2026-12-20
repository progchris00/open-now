"use client";

/**
 * UI41-2: a new offer interrupts whatever tab the rider is on. Phone: a
 * full-screen sheet; desktop: a centred dialog over a scrim. The fee is the
 * biggest thing on it; the cash needed is amber; Accept is the larger,
 * green button under the thumb. The phone vibrates once per offer. When
 * the countdown ends the offer simply goes (the server declines it).
 */
import { useEffect, useId, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { type Offer, useAnswerOffer, useCurrentOffer, useRiderMe, useRiderTask } from "@/api/rider";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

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
    <div className="fixed inset-0 z-50 grid bg-canvas lg:place-items-center lg:bg-scrim/50 lg:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={heading}
        className="flex min-h-full w-full flex-col gap-6 overflow-y-auto bg-canvas px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:min-h-0 lg:max-w-md lg:rounded-dock lg:bg-surface lg:p-7 lg:shadow-overlay"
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

        <dl className="grid gap-4 rounded-card bg-surface p-5 lg:bg-canvas">
          <div className="grid gap-0.5">
            <dt className="text-sm font-semibold text-muted">Pick up</dt>
            <dd className="text-[1.0625rem] font-bold">
              {offer.shop_name}, {offer.pickup_barangay}
            </dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-sm font-semibold text-muted">Drop off</dt>
            <dd className="text-[1.0625rem] font-bold">{offer.dropoff_barangay}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-sm font-semibold text-muted">Cash you need for the shop</dt>
            <dd className="r-num text-readout text-sodium-ink">{formatPeso(offer.cash_needed)}</dd>
          </div>
        </dl>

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
          <button
            ref={accept}
            type="button"
            disabled={answer.isPending || left === 0}
            onClick={() => answer.mutate({ id: offer.id, accept: true })}
            className="min-h-16 rounded-dock bg-brand text-lg font-extrabold text-on-fill hover:bg-brand-strong disabled:opacity-50"
          >
            Accept
          </button>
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
