"use client";

/**
 * R2 Go online and R3 New offer (S3-08.2, S3-09.2). Offline: the cash you
 * have now and Go online. Online: waiting for offers, or the offer with the
 * pickup, the drop-off area, the cash needed, your fee and the time left.
 * Desktop: the status on the left, the offer or today's summary on the right.
 *
 * UI1 (final rider UI): riders are outdoors and moving, so the online
 * switch is the one big control, today's deliveries and earnings sit under
 * it, and a new offer fills the phone screen with a countdown ring and big
 * Accept / Decline buttons (the phone vibrates once per new offer).
 */
import { Bike, ChevronRight, Radar } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type Offer,
  useAnswerOffer,
  useCurrentOffer,
  useGoOffline,
  useGoOnline,
  useRiderEarnings,
  useRiderMe,
  useRiderTask,
} from "@/api/rider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { PhClock } from "@/components/clock/PhClock";

import { Banner, HeroCard, Stat, StatusPill } from "./ui";
import { useShareLocation } from "./useShareLocation";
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
          className={cn(left <= 15 ? "stroke-danger" : "stroke-brand", "transition-[stroke-dashoffset] duration-1000")}
        />
      </svg>
      <span className="absolute inset-0 grid place-content-center text-sm font-bold">{left}</span>
    </div>
  );
}

function OfferCard({ offer }: { offer: Offer }) {
  const answer = useAnswerOffer();
  const left = useSecondsLeft(offer.expires_at);
  const [total] = useState(() => Math.max(left, 1));
  useEffect(() => {
    globalThis.navigator?.vibrate?.([200, 100, 200]);
  }, [offer.id]);
  return (
    <section
      aria-labelledby="offer-heading"
      className={cn(
        "grid content-start gap-4 bg-surface p-5",
        // Phone: the whole screen, above the navigation. Desktop: a card.
        "fixed inset-0 z-40 overflow-y-auto pt-8 xl:static xl:z-auto xl:rounded-card xl:border-2 xl:border-brand xl:pt-5",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="offer-heading" className="text-2xl font-bold">
            New delivery
          </h2>
          <Badge tone="warning" className="justify-self-start">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left to accept
          </Badge>
        </div>
        <CountdownRing left={left} total={total} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-card bg-brand-soft p-4">
          <p className="text-sm text-muted">Your fee</p>
          <p className="text-3xl font-extrabold text-brand-strong">{formatPeso(offer.fee)}</p>
        </div>
        <div className="rounded-card bg-canvas p-4">
          <p className="text-sm text-muted">Cash needed</p>
          <p className="text-3xl font-extrabold">{formatPeso(offer.cash_needed)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
        <dt className="text-muted">Pick up</dt>
        <dd className="font-bold">
          {offer.shop_name}, {offer.pickup_barangay}
        </dd>
        <dt className="text-muted">Drop off</dt>
        <dd className="font-bold">{offer.dropoff_barangay}</dd>
      </dl>
      {answer.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(answer.error, "That did not work.")}
        </p>
      )}
      <div className="mt-auto grid grid-cols-[2fr_1fr] gap-2 xl:mt-0">
        <Button
          size="lg"
          className="min-h-14 text-lg"
          disabled={answer.isPending || left === 0}
          onClick={() => answer.mutate({ id: offer.id, accept: true })}
        >
          Accept
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="min-h-14 text-lg"
          disabled={answer.isPending}
          onClick={() => answer.mutate({ id: offer.id, accept: false })}
        >
          Decline
        </Button>
      </div>
    </section>
  );
}

/** UI38-3: Today: deliveries, earned, cash (amber "Settle soon" at the admin's cash alert). */
function TodaySummary({ alert }: { alert: number }) {
  const earnings = useRiderEarnings();
  if (!earnings.data) return null;
  const today = earnings.data.today;
  const cash = Number(earnings.data.cash_on_hand);
  const settle = alert > 0 && cash >= alert;
  return (
    <section aria-labelledby="today-heading" className="grid gap-3 rounded-card border border-line bg-surface p-4">
      <div className="grid gap-3">
        <h2 id="today-heading" className="text-base font-semibold">
          Today
        </h2>
        {/* Two columns on narrow phones (cash takes the row), three from 400 px. */}
        <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-3">
          <Stat label="Deliveries" value={today.deliveries} />
          <Stat label="Earned" value={formatPeso(today.fees)} />
          <Stat
            label="Cash on hand"
            value={formatPeso(earnings.data.cash_on_hand)}
            tone={settle ? "amber" : undefined}
            className="col-span-2 min-[400px]:col-span-1"
            hint={settle ? <StatusPill tone="amber">Settle soon</StatusPill> : undefined}
          />
        </div>
      </div>
      <Link href="/rider/earnings" className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-brand">
        See earnings <ChevronRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  );
}

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function RiderHome() {
  const me = useRiderMe();
  const online = me.data?.online ?? false;
  const offer = useCurrentOffer(online);
  const task = useRiderTask();
  const goOnline = useGoOnline();
  const goOffline = useGoOffline();
  const [cash, setCash] = useState("");
  const sharing = useShareLocation(online);

  if (me.isPending) return <LoadingState />;
  if (me.isError || !me.data) {
    return <ErrorState message="Your rider account could not be loaded." onRetry={() => void me.refetch()} />;
  }
  const first = (me.data.name ?? "").trim().split(/\s+/)[0];

  return (
    <div className="grid gap-4 xl:grid-cols-[26rem_minmax(0,1fr)] xl:items-start">
      <div className="grid gap-4">
        <HeroCard tone={online ? "green" : "plain"}>
          <div className="flex items-start justify-between gap-3">
            <div className="grid min-w-0 gap-0.5">
              <h1 className="text-2xl leading-tight font-bold break-words">
                {first ? (
                  <>
                    <span className="block text-sm font-medium text-muted">{greeting()},</span>
                    {first}
                  </>
                ) : (
                  "Home"
                )}
              </h1>
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <PhClock compact />
                <span aria-hidden="true">·</span>
                <span>{me.data.area_name}</span>
              </p>
            </div>
            <StatusPill tone={online ? "green" : "neutral"}>{online ? "Online" : "Offline"}</StatusPill>
          </div>
          {online ? (
            <>
              <div className="flex items-center gap-3">
                <span className="relative flex size-3" aria-hidden="true">
                  <span className="r-pulse absolute inline-flex size-full rounded-full bg-brand" />
                  <span className="relative inline-flex size-3 rounded-full bg-brand" />
                </span>
                <p className="text-lg font-semibold">You&apos;re online</p>
              </div>
              <p className="text-sm text-muted">
                Openow sees your location while you&apos;re online, to send you nearby orders. It stops when you go offline.
              </p>
              {sharing.denied && (
                <Banner
                  tone="amber"
                  title="Location is off for Openow"
                  action={
                    <details className="group">
                      <summary className="cursor-pointer list-none underline underline-offset-2">How to turn it on</summary>
                      <ol className="mt-2 list-decimal space-y-1 pl-5 font-normal text-ink/80">
                        <li>Tap the lock or tune icon beside the web address.</li>
                        <li>Open Site settings, then Location, and choose Allow.</li>
                        <li>Also check that your phone&apos;s Location is on, then reload Openow.</li>
                      </ol>
                    </details>
                  }
                >
                  Turn it on to get nearby orders.
                </Banner>
              )}
              <Button variant="secondary" size="lg" className="min-h-14 bg-surface" onClick={() => goOffline.mutate(undefined)}>
                Go offline
              </Button>
            </>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                goOnline.mutate((Number(cash) || 0).toFixed(2));
              }}
            >
              <Field
                label="Cash you have now"
                hint="Offers only show orders you can pay for with this cash."
              >
                <Input
                  inputMode="decimal"
                  required
                  className="r-num h-14 text-xl"
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                />
              </Field>
              {goOnline.isError && (
                <p role="alert" className="text-danger">
                  {errorMessage(goOnline.error, "You could not go online.")}
                </p>
              )}
              <Button type="submit" size="lg" className="min-h-14 text-lg" disabled={goOnline.isPending}>
                Go online
              </Button>
            </form>
          )}
        </HeroCard>
        <TodaySummary alert={Number(me.data.cash_alert ?? 0)} />
      </div>

      <div className="grid gap-4">
        {task.data?.order ? (
          <HeroCard tone="green">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-on-fill">
                <Bike aria-hidden="true" className="size-5" />
              </span>
              <div className="grid min-w-0">
                <h2 className="text-lg font-bold">You have a delivery</h2>
                <p className="truncate text-sm text-muted">Order #{task.data.order.id} from {task.data.order.shop_name}</p>
              </div>
            </div>
            <Link href="/rider/tasks" className={buttonVariants({ size: "lg", className: "min-h-14 text-lg" })}>
              Open the task
            </Link>
          </HeroCard>
        ) : offer.data?.offer ? (
          <OfferCard offer={offer.data.offer} />
        ) : (
          online && (
            <section className="flex items-center gap-4 rounded-card border border-line bg-surface p-4">
              <span className="relative grid size-12 shrink-0 place-items-center" aria-hidden="true">
                <span className="r-pulse absolute inset-0 rounded-full bg-brand/30" />
                <span className="relative grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
                  <Radar className="size-6" />
                </span>
              </span>
              <div className="grid gap-0.5">
                <p className="font-semibold">Waiting for offers</p>
                <p className="text-sm text-muted">The phone vibrates and you get an SMS when one arrives.</p>
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
