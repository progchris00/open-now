"use client";

/**
 * R2 Go online and R3 New offer (S3-08.2, S3-09.2). Offline: the cash you
 * have now and Go online. Online: waiting for offers, or the offer with the
 * pickup, the drop-off area, the cash needed, your fee and the time left.
 * Desktop: the status on the left, the offer or today's summary on the right.
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type Offer,
  useAnswerOffer,
  useCurrentOffer,
  useGoOffline,
  useGoOnline,
  useRiderMe,
  useRiderTask,
} from "@/api/rider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

function useSecondsLeft(until: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
}

function OfferCard({ offer }: { offer: Offer }) {
  const answer = useAnswerOffer();
  const left = useSecondsLeft(offer.expires_at);
  return (
    <section aria-labelledby="offer-heading" className="grid gap-3 rounded-card border-2 border-brand bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="offer-heading" className="text-xl font-bold">
          New delivery
        </h2>
        <Badge tone="warning">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left to accept
        </Badge>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <dt className="text-muted">Pick up</dt>
        <dd className="font-bold">
          {offer.shop_name}, {offer.pickup_barangay}
        </dd>
        <dt className="text-muted">Drop off</dt>
        <dd className="font-bold">{offer.dropoff_barangay}</dd>
        <dt className="text-muted">Cash needed</dt>
        <dd className="font-bold">{formatPeso(offer.cash_needed)}</dd>
        <dt className="text-muted">Your fee</dt>
        <dd className="font-bold">{formatPeso(offer.fee)}</dd>
      </dl>
      {answer.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(answer.error, "That did not work.")}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          size="lg"
          className="flex-1"
          disabled={answer.isPending || left === 0}
          onClick={() => answer.mutate({ id: offer.id, accept: true })}
        >
          Accept
        </Button>
        <Button
          variant="secondary"
          size="lg"
          disabled={answer.isPending}
          onClick={() => answer.mutate({ id: offer.id, accept: false })}
        >
          Decline
        </Button>
      </div>
    </section>
  );
}

export function RiderHome() {
  const me = useRiderMe();
  const online = me.data?.online ?? false;
  const offer = useCurrentOffer(online);
  const task = useRiderTask();
  const goOnline = useGoOnline();
  const goOffline = useGoOffline();
  const [cash, setCash] = useState("");

  if (me.isPending) return <LoadingState />;
  if (me.isError || !me.data) {
    return <ErrorState message="Your rider account could not be loaded." onRetry={() => void me.refetch()} />;
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
      <Card className="grid gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Home</h1>
          <Badge tone={online ? "good" : "neutral"}>{online ? "Online" : "Offline"}</Badge>
        </div>
        {online ? (
          <>
            <p className="text-muted">
              Cash on hand: <span className="font-bold text-ink">{formatPeso(me.data.cash_on_hand ?? "0")}</span>
            </p>
            <Button variant="secondary" onClick={() => goOffline.mutate(undefined)}>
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
              <Input inputMode="decimal" required value={cash} onChange={(e) => setCash(e.target.value)} />
            </Field>
            {goOnline.isError && (
              <p role="alert" className="text-danger">
                {errorMessage(goOnline.error, "You could not go online.")}
              </p>
            )}
            <Button type="submit" size="lg" disabled={goOnline.isPending}>
              Go online
            </Button>
          </form>
        )}
      </Card>

      <div className="grid gap-4">
        {task.data?.order ? (
          <Card className="grid gap-2">
            <h2 className="text-xl font-bold">You have a delivery</h2>
            <p className="text-muted">Order #{task.data.order.id} from {task.data.order.shop_name}</p>
            <Link href="/rider/tasks" className={buttonVariants({ size: "lg" })}>
              Open the task
            </Link>
          </Card>
        ) : offer.data?.offer ? (
          <OfferCard offer={offer.data.offer} />
        ) : (
          online && (
            <Card>
              <p className="font-bold">Waiting for offers</p>
              <p className="text-muted">A sound and an SMS when one arrives.</p>
            </Card>
          )
        )}
      </div>
    </div>
  );
}
