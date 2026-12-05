"use client";

/**
 * R4-R6 The delivery, one step at a time (S3-11.2, S3-13.2, S3-14.2):
 * go to the shop and pay the amount shown, wait for the shop to confirm,
 * deliver and collect with the change to give, then mark it Delivered.
 * The main button sits at the bottom on phones. Desktop: the step on the
 * left, the order and the checklist on the right.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type Step, type Task, useRiderQueue, useRiderTask, useTaskStep } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { OpenInMapApp } from "@/components/map/OpenInMapApp";
import { TaskMap } from "@/components/map/TaskMap";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

type Queued = ReadonlySet<Step["step"]>;

const STEP_LABELS: Record<Step["step"], string> = {
  pickup: "Paid the shop",
  collect: "Collected the cash",
  delivered: "Delivered",
  fail: "Something went wrong",
};

/** Taps saved without signal (S4-03.1): shown until they are sent. */
function SavedTaps({ steps }: { steps: Step["step"][] }) {
  if (steps.length === 0) return null;
  return (
    <p role="status" className="rounded-control bg-warning-soft p-3 text-warning xl:col-span-2">
      Saved, will send when you have signal: {steps.map((name) => STEP_LABELS[name]).join(", ")}.
    </p>
  );
}

function AtShop({ order, queued }: { order: Task; queued: Queued }) {
  const step = useTaskStep();
  const paid = step.isSuccess || queued.has("pickup");
  return (
    <Card className="grid gap-3">
      <h1 className="text-2xl font-bold">Go to the shop</h1>
      <div className="grid gap-2 md:flex md:items-start md:justify-between md:gap-4">
        <div>
          <p className="font-bold">
            {order.shop_name} · {order.shop_street}, {order.shop_barangay}
          </p>
          <p className="text-muted">Landmark: {order.shop_landmark}</p>
        </div>
        <OpenInMapApp lat={order.shop_lat} lng={order.shop_lng} label={order.shop_name} />
      </div>
      <p className="rounded-control bg-canvas p-3 text-lg">
        Show <span className="font-bold">Order #{order.id}</span>. Pay the shop{" "}
        {formatPeso(order.pickup_amount)}.
      </p>
      {paid ? (
        <p className="font-bold text-brand">Paid. Waiting for the shop to confirm it got the cash.</p>
      ) : (
        <Button
          size="lg"
          className="fixed inset-x-4 bottom-20 z-20 md:static"
          disabled={step.isPending}
          onClick={() => step.mutate({ id: order.id, step: "pickup" })}
        >
          I paid the shop
        </Button>
      )}
      {step.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(step.error, "The payment could not be recorded.")}
        </p>
      )}
    </Card>
  );
}

const PROBLEMS = [
  ["unreachable", "Customer did not answer"],
  ["refused", "Customer refused the order"],
  ["short", "Customer is short on cash"],
] as const;

/** R7a: the customer is unreachable, refused or short on cash. */
function ProblemForm({ order }: { order: Task }) {
  const step = useTaskStep();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof PROBLEMS)[number][0]>("unreachable");
  const [calls, setCalls] = useState("0");
  const [waited, setWaited] = useState("0");
  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Something went wrong
      </Button>
    );
  }
  return (
    <form
      className="grid gap-2 rounded-control border border-line p-3"
      onSubmit={(event) => {
        event.preventDefault();
        step.mutate({
          id: order.id,
          step: "fail",
          reason,
          calls: Number(calls) || 0,
          waited: Number(waited) || 0,
        });
      }}
    >
      <Field label="What happened">
        <Select
          value={reason}
          onChange={(event) => setReason(event.target.value as typeof reason)}
        >
          {PROBLEMS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Calls made">
          <Input type="number" min={0} value={calls} onChange={(e) => setCalls(e.target.value)} />
        </Field>
        <Field label="Minutes waited">
          <Input type="number" min={0} value={waited} onChange={(e) => setWaited(e.target.value)} />
        </Field>
      </div>
      {step.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(step.error, "That did not work.")}
        </p>
      )}
      <Button type="submit" variant="danger" disabled={step.isPending}>
        Bring the order back
      </Button>
    </form>
  );
}

/** R7b: bring a failed order back to the shop. */
function ReturnCard({ order }: { order: Task }) {
  return (
    <Card className="grid gap-3">
      <h1 className="text-2xl font-bold">Return to the shop</h1>
      <p className="font-bold">
        {order.shop_name} · {order.shop_street}, {order.shop_barangay}
      </p>
      <p className="rounded-control bg-canvas p-3">
        Give the items back. The shop refunds you {formatPeso(order.pickup_amount)} plus the
        return fee, then this delivery closes.
      </p>
    </Card>
  );
}

function AtDoor({ order, queued }: { order: Task; queued: Queued }) {
  const step = useTaskStep();
  const [other, setOther] = useState<string | null>(null);
  const [collectedNow, setCollected] = useState(false);
  const collected = collectedNow || queued.has("collect");
  const delivered = queued.has("delivered");
  const collect = (amount: string) =>
    step.mutate({ id: order.id, step: "collect", amount }, { onSuccess: () => setCollected(true) });

  return (
    <Card className="grid gap-3">
      <h1 className="text-2xl font-bold">Deliver and collect</h1>
      <div className="grid gap-2 md:flex md:items-start md:justify-between md:gap-4">
        <div>
          <p className="font-bold">
            {order.customer_name} · {order.street}, {order.barangay}
          </p>
          <p className="text-muted">
            Landmark: {order.landmark}
            {order.delivery_note ? ` · ${order.delivery_note}` : ""}
          </p>
        </div>
        <OpenInMapApp
          lat={order.drop_lat}
          lng={order.drop_lng}
          label={order.customer_name || "Drop-off"}
        />
      </div>
      {order.customer_mobile && (
        <a className="font-bold text-brand underline" href={`tel:${order.customer_mobile}`}>
          Call {order.customer_name || "the customer"}
        </a>
      )}
      <p className="rounded-control bg-canvas p-3 text-lg">
        Collect <span className="font-bold">{formatPeso(order.total)}</span>.{" "}
        The customer said they will pay with {formatPeso(order.bill)}: Give{" "}
        {formatPeso(order.change)} change.
      </p>
      {order.senior_pwd && <p className="font-bold">Check the Senior or PWD ID.</p>}
      {collected ? (
        <Button
          size="lg"
          disabled={step.isPending || delivered}
          onClick={() => step.mutate({ id: order.id, step: "delivered" })}
        >
          Mark Delivered
        </Button>
      ) : (
        <div className="grid gap-2">
          <Button size="lg" disabled={step.isPending} onClick={() => collect(order.bill)}>
            I collected {formatPeso(order.bill)}
          </Button>
          {other === null ? (
            <Button variant="ghost" onClick={() => setOther("")}>
              The customer paid a different amount
            </Button>
          ) : (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                collect((Number(other) || 0).toFixed(2));
              }}
            >
              <Field label="Amount received">
                <Input inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} />
              </Field>
              <Button type="submit" variant="secondary">
                Record the amount
              </Button>
            </form>
          )}
        </div>
      )}
      {!collected && <ProblemForm order={order} />}
      {step.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(step.error, "That did not work. Try again.")}
        </p>
      )}
    </Card>
  );
}

export function RiderTask() {
  const task = useRiderTask();
  const saved = useRiderQueue();
  if (task.isPending) return <LoadingState />;
  if (task.isError) {
    return <ErrorState message="Your task could not be loaded." onRetry={() => void task.refetch()} />;
  }
  const order = task.data.order;
  const steps = saved
    .filter((entry) => order && entry.item.id === order.id)
    .map((entry) => entry.item.step);
  if (!order) {
    return (
      <div className="grid gap-4">
        <SavedTaps steps={saved.map((entry) => entry.item.step)} />
        <EmptyState title="No delivery right now." />
      </div>
    );
  }
  const queued: Queued = new Set(steps);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      <SavedTaps steps={steps} />
      <TaskMap
        shop={{ latitude: order.shop_lat, longitude: order.shop_lng }}
        dropOff={
          order.drop_lat != null && order.drop_lng != null
            ? { latitude: order.drop_lat, longitude: order.drop_lng }
            : null
        }
      />
      {order.status === "ready" ? (
        <AtShop order={order} queued={queued} />
      ) : order.status === "failed" ? (
        <ReturnCard order={order} />
      ) : (
        <AtDoor order={order} queued={queued} />
      )}
      <Card className="grid gap-2">
        <h2 className="font-bold">Checklist</h2>
        <ol className="grid gap-1 text-sm">
          <li>1. At pickup, hand over {formatPeso(order.pickup_amount)}.</li>
          <li>2. Collect {formatPeso(order.total)} at the door and give the change.</li>
          <li>3. Mark it Delivered. You keep {formatPeso(order.delivery_fee ?? "0")}.</li>
        </ol>
      </Card>
    </div>
  );
}
