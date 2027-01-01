"use client";

/**
 * UI41-2: Ride, the rider's one place for "now" (Home and Tasks before).
 * Offline: go online with the cash you have. Online: looking for orders
 * (an offer takes over from the shell, on any tab). With a delivery: the
 * steps. Today's figures sit beside it on desktop and under it on phones.
 */
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { errorMessage } from "@/api/client";
import { useGoOffline, useGoOnline, useRiderEarnings, useRiderMe, useRiderQueue, useRiderTask } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { ActionDock, Readout } from "../kit/layout";
import { Banner, StatusPill } from "../ui";
import { useShareLocation } from "../useShareLocation";
import { Delivery, SavedTaps } from "./Delivery";
import { Finding, ONLINE_SINCE_KEY } from "./Finding";
import { RideMap } from "./RideMap";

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
    // UI83: a strip under the hero; three tiles in a row when there is room.
    <section aria-labelledby="today-heading" className="@container grid gap-4 rounded-card bg-surface p-5">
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
          <div className="grid grid-cols-2 gap-4 @[32rem]:grid-cols-3">
            <Readout label="Earned" value={formatPeso(data.today.fees)} tone="brand" />
            <Readout label="Deliveries" value={data.today.deliveries} />
            <div className="col-span-2 grid gap-2 border-t border-line pt-4 @[32rem]:col-span-1 @[32rem]:border-t-0 @[32rem]:border-l @[32rem]:pt-0 @[32rem]:pl-4">
              <Readout label="Cash on hand" value={formatPeso(data.cash_on_hand)} tone={settle ? "sodium" : undefined} />
              {settle && (
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="amber">Settle soon</StatusPill>
                  <span className="text-sm text-muted">Pay Openow from your wallet.</span>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">{earnings.isError ? "Today's figures could not be loaded." : "Loading today's figures…"}</p>
      )}
    </section>
  );
}

/**
 * UI84-3: map-first. Phones: the area map on top and the cards rising over it
 * as a sheet that scrolls with the page (no drag to learn, no scroll trap).
 * Desktop: the map on the left and the cards in a 26rem panel. Without map
 * tiles the map slot stays empty and the cards fill the page.
 */
function RideLayout({ map, children }: { map: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[80rem] grid-cols-[minmax(0,1fr)] lg:gap-6 lg:has-[[data-ride-map]:not(:empty)]:grid-cols-[minmax(0,1fr)_26rem]">
      <div
        data-ride-map=""
        className="-mx-4 -mt-4 h-[38dvh] min-h-56 overflow-hidden empty:hidden lg:sticky lg:top-24 lg:mx-0 lg:mt-0 lg:h-[calc(100dvh-8rem)] lg:rounded-card lg:ring-1 lg:ring-line"
      >
        {map}
      </div>
      <div className="m-sheet relative z-10 grid grid-cols-[minmax(0,1fr)] content-start gap-5 [[data-ride-map]:not(:empty)+&]:-mx-4 [[data-ride-map]:not(:empty)+&]:-mt-6 [[data-ride-map]:not(:empty)+&]:rounded-t-dock [[data-ride-map]:not(:empty)+&]:bg-canvas [[data-ride-map]:not(:empty)+&]:px-4 [[data-ride-map]:not(:empty)+&]:pt-3 lg:[[data-ride-map]:not(:empty)+&]:m-0 lg:[[data-ride-map]:not(:empty)+&]:rounded-none lg:[[data-ride-map]:not(:empty)+&]:bg-transparent lg:[[data-ride-map]:not(:empty)+&]:p-0">
        <span
          aria-hidden="true"
          className="mx-auto hidden h-1.5 w-10 rounded-full bg-line [[data-ride-map]:not(:empty)+*>&]:block lg:[[data-ride-map]:not(:empty)+*>&]:hidden"
        />
        {children}
      </div>
    </div>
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
    // UI51-3: the online timer starts again next time.
    try {
      localStorage.removeItem(ONLINE_SINCE_KEY);
    } catch {
      // Private mode: nothing stored.
    }
    return (
      <RideLayout map={<RideMap areaId={me.data.area} position={null} online={false} />}>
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
        <Today alert={alert} />
      </RideLayout>
    );
  }

  return (
    <RideLayout map={<RideMap areaId={me.data.area} position={sharing.position} online />}>
      {delivered && (
        <p role="status" className="flex items-center gap-3 rounded-card bg-brand-soft p-4 font-bold text-brand-strong">
          <CircleCheck aria-hidden="true" className="size-6 shrink-0" />
          {`Delivered. You earned ${formatPeso(delivered)}.`}
        </p>
      )}
      <div className="pt-1">
        <Greeting name={me.data.name} />
      </div>
      <Finding area={me.data.area_name} cash={me.data.cash_on_hand} locationOff={sharing.denied} online={online} />
      <Today alert={alert} />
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
        <Button
          variant="secondary"
          size="lg"
          className="min-h-16 rounded-dock text-lg"
          disabled={goOffline.isPending}
          onClick={() => goOffline.mutate(undefined)}
        >
          Go offline
        </Button>
      </ActionDock>
    </RideLayout>
  );
}
