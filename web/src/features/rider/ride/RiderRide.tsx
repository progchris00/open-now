"use client";

/**
 * UI41-2: Ride, the rider's one place for "now" (Home and Tasks before).
 * Offline: go online with the cash you have. Online: looking for orders
 * (an offer takes over from the shell, on any tab). With a delivery: the
 * steps. Today's figures sit beside it on desktop and under it on phones.
 */
import { CircleCheck, Radar } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { useGoOffline, useGoOnline, useRiderEarnings, useRiderMe, useRiderQueue, useRiderTask } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { ActionDock, Readout, RiderColumns } from "../kit/layout";
import { Banner, StatusPill } from "../ui";
import { useShareLocation } from "../useShareLocation";
import { Delivery, SavedTaps } from "./Delivery";

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Today: earned, deliveries and cash on hand (amber with "Settle soon" at the alert). */
function Today({ alert }: { alert: number }) {
  const earnings = useRiderEarnings();
  const data = earnings.data;
  const cash = Number(data?.cash_on_hand ?? 0);
  const settle = alert > 0 && cash >= alert;
  return (
    <section aria-labelledby="today-heading" className="grid gap-5 rounded-card bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-heading" className="text-lg font-bold">
          Today
        </h2>
        <Link href="/rider/wallet" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          Open wallet
        </Link>
      </div>
      {data ? (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Readout label="Earned" value={formatPeso(data.today.fees)} tone="brand" />
            <Readout label="Deliveries" value={data.today.deliveries} />
          </div>
          <div className="grid gap-2 border-t border-line pt-4">
            <Readout label="Cash on hand" value={formatPeso(data.cash_on_hand)} size="sm" tone={settle ? "sodium" : undefined} />
            {settle && (
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone="amber">Settle soon</StatusPill>
                <span className="text-sm text-muted">Pay Openow from your wallet.</span>
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">{earnings.isError ? "Today's figures could not be loaded." : "Loading today's figures…"}</p>
      )}
    </section>
  );
}

function Greeting({ name }: { name?: string | null }) {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first ? <p className="text-[0.9375rem] font-semibold text-muted">{`${greeting()}, ${first}`}</p> : null;
}

export function RiderRide() {
  const me = useRiderMe();
  const task = useRiderTask();
  const saved = useRiderQueue();
  const goOnline = useGoOnline();
  const goOffline = useGoOffline();
  const [cash, setCash] = useState("");
  const [delivered, setDelivered] = useState<string | null>(null);
  const online = me.data?.online ?? false;
  const sharing = useShareLocation(online);

  const order = task.data?.order;
  if (order) return <Delivery order={order} onDelivered={setDelivered} />;
  if (task.isPending || me.isPending) return <LoadingState />;
  if (me.isError || !me.data) {
    return <ErrorState message="Your rider account could not be loaded." onRetry={() => void me.refetch()} />;
  }
  const alert = Number(me.data.cash_alert ?? 0);
  const queued = saved.map((entry) => entry.item.step);

  if (!online) {
    return (
      <RiderColumns aside={<Today alert={alert} />}>
        <header className="grid gap-1.5 pt-1">
          <Greeting name={me.data.name} />
          <h1 className="text-readout">You&apos;re offline</h1>
          <p className="text-[1.0625rem] text-muted">Go online to get delivery offers near you.</p>
        </header>
        <form
          id="go-online"
          className="grid gap-4 rounded-card bg-surface p-5"
          onSubmit={(event) => {
            event.preventDefault();
            goOnline.mutate((Number(cash) || 0).toFixed(2));
          }}
        >
          <Field label="Cash you have now" hint="Offers only show orders you can pay the shop for with this cash.">
            <Input
              inputMode="decimal"
              required
              placeholder="0.00"
              className="r-num h-16 text-[1.625rem] font-extrabold"
              value={cash}
              onChange={(e) => setCash(e.target.value)}
            />
          </Field>
          {goOnline.isError && (
            <p role="alert" className="font-semibold text-danger">
              {errorMessage(goOnline.error, "You could not go online. Try again.")}
            </p>
          )}
        </form>
        <ActionDock>
          <Button type="submit" form="go-online" size="lg" className="min-h-16 rounded-dock text-lg" disabled={goOnline.isPending}>
            Go online
          </Button>
        </ActionDock>
      </RiderColumns>
    );
  }

  return (
    <RiderColumns aside={<Today alert={alert} />}>
      {delivered && (
        <p role="status" className="flex items-center gap-3 rounded-card bg-brand-soft p-4 font-bold text-brand-strong">
          <CircleCheck aria-hidden="true" className="size-6 shrink-0" />
          {`Delivered. You earned ${formatPeso(delivered)}.`}
        </p>
      )}
      <header className="grid gap-1.5 pt-1">
        <Greeting name={me.data.name} />
        <h1 className="text-readout">Looking for orders near you</h1>
      </header>
      <div className="flex items-center gap-5 rounded-card bg-surface p-5">
        <span className="relative grid size-20 shrink-0 place-items-center" aria-hidden="true">
          <span className="r-pulse absolute inset-0 rounded-full bg-brand/25" />
          <span className="relative grid size-20 place-items-center rounded-full bg-brand-soft text-brand-strong">
            <Radar className="size-9" />
          </span>
        </span>
        <p className="text-[1.0625rem]">Keep Openow open. Your phone vibrates when an offer comes.</p>
      </div>
      {sharing.denied && (
        <Banner
          tone="amber"
          title="Location is off for Openow"
          action={
            <details className="group">
              <summary className="cursor-pointer list-none underline underline-offset-2">How to turn it on</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 font-normal">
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
      <ActionDock>
        <SavedTaps steps={queued} />
        <Button variant="secondary" size="lg" className="min-h-16 rounded-dock text-lg" disabled={goOffline.isPending} onClick={() => goOffline.mutate(undefined)}>
          Go offline
        </Button>
      </ActionDock>
    </RiderColumns>
  );
}
