"use client";

/**
 * R4-R6 The delivery, one step at a time (S3-11.2, S3-13.2, S3-14.2):
 * go to the shop and pay the amount shown, wait for the shop to confirm,
 * deliver and collect with the change to give, then mark it Delivered.
 * The main button sits at the bottom on phones. Desktop: the step on the
 * left, the order and the checklist on the right.
 */
import { Bike } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ApiError, errorMessage } from "@/api/client";
import {
  type Step,
  type Task,
  useDeliveryPhoto,
  usePickupPhoto,
  useRiderQueue,
  useRiderTask,
  useTaskStep,
} from "@/api/rider";
import { Button, buttonVariants } from "@/components/ui/button";
import { OpenInMapApp } from "@/components/map/OpenInMapApp";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { Directions } from "./Directions";
import { RiderRoute } from "./RiderRoute";
import { EmptyState as RiderEmpty } from "./ui";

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
  const confirm = useConfirm();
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
        Show <span className="font-bold">Order #{order.id}</span>.{" "}
        {order.payment_method === "online"
          ? "It is paid online, so you pay the shop nothing."
          : `Pay the shop ${formatPeso(order.pickup_amount)}.`}
      </p>
      {paid ? (
        <p className="font-bold text-brand">Paid. Waiting for the shop to confirm it got the cash.</p>
      ) : (
        <Button
          size="lg"
          className="fixed inset-x-4 bottom-20 z-20 md:static"
          disabled={step.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: "Did you pay the shop?",
              body: `Only tap Yes after you handed ${formatPeso(order.pickup_amount)} to the shop.`,
              confirmLabel: "Yes, I paid",
            });
            if (answer.ok) step.mutate({ id: order.id, step: "pickup" });
          }}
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

/**
 * R2: after the shop confirms the cash, a photo of the order as proof of
 * pickup: take it, check the preview (Retake or Use this photo), upload.
 * Only then the deliver and collect screen.
 */
function PickupPhotoStep({ order, onSaved }: { order: Task; onSaved: () => void }) {
  const upload = usePickupPhoto();
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const offline = upload.isError && !(upload.error instanceof ApiError);

  return (
    <Card className="grid gap-3">
      <h1 className="text-2xl font-bold">Take a photo of the order</h1>
      <p className="text-muted">
        The shop confirmed your cash. Take a clear photo of the order as proof of pickup before
        you go to {order.customer_name || "the customer"}.
      </p>
      {preview ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
          <img
            src={preview}
            alt="Pickup photo preview"
            className="max-h-72 w-full rounded-control object-contain bg-canvas"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => setPhoto(null)} disabled={upload.isPending}>
              Retake
            </Button>
            <Button
              disabled={upload.isPending}
              onClick={() => photo && upload.mutate({ id: order.id, photo }, { onSuccess: onSaved })}
            >
              {upload.isPending ? "Sending…" : "Use this photo"}
            </Button>
          </div>
        </>
      ) : (
        <label className="grid gap-2">
          <span className="font-bold">Photo of the order</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="text-sm"
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
          />
        </label>
      )}
      {upload.isError && (
        <p role="alert" className="text-danger">
          {offline
            ? "No signal: the photo was not sent. Keep it and tap Use this photo again when you are back online."
            : errorMessage(upload.error, "The photo could not be sent. Try again.")}
        </p>
      )}
    </Card>
  );
}

/**
 * UI11-3: at the door, after collecting, a photo of the package (not the
 * customer) before Delivered, while the setting asks for it.
 */
function DoorPhoto({ order, onSaved }: { order: Task; onSaved: () => void }) {
  const upload = useDeliveryPhoto();
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  return (
    <div className="grid gap-2 rounded-control border border-line p-3">
      <p className="font-bold">Take a delivery photo</p>
      <p className="text-sm text-muted">Photograph the package at the door, not the customer.</p>
      {preview ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
          <img src={preview} alt="Delivery photo preview" className="max-h-60 w-full rounded-control bg-canvas object-contain" />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => setPhoto(null)} disabled={upload.isPending}>
              Retake
            </Button>
            <Button disabled={upload.isPending} onClick={() => photo && upload.mutate({ id: order.id, photo }, { onSuccess: onSaved })}>
              {upload.isPending ? "Sending…" : "Use this photo"}
            </Button>
          </div>
        </>
      ) : (
        <label className="grid gap-1">
          <span className="text-sm font-bold">Photo at the door</span>
          <input type="file" accept="image/*" capture="environment" className="text-sm" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
      )}
      {upload.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(upload.error, "The photo could not be sent. Try again.")}
        </p>
      )}
    </div>
  );
}

function AtDoor({ order, queued, announce }: { order: Task; queued: Queued; announce: boolean }) {
  const step = useTaskStep();
  const [other, setOther] = useState<string | null>(null);
  const [collectedNow, setCollected] = useState(false);
  const collected = collectedNow || queued.has("collect");
  const [doorSaved, setDoorSaved] = useState(false);
  const needsDoorPhoto = Boolean(order.delivery_photo_required) && !order.has_delivery_photo && !doorSaved;
  const delivered = queued.has("delivered");
  // P1: online orders are paid to the shop; collect only the delivery fee.
  const online = order.payment_method === "online";
  const confirm = useConfirm();
  const collect = async (amount: string) => {
    const change = online ? "0" : order.change;
    const answer = await confirm({
      title: "Did you collect the cash?",
      body: `Collected ${formatPeso(amount)} (change ${formatPeso(change)}).`,
      confirmLabel: "Yes, collected",
    });
    if (!answer.ok) return;
    step.mutate({ id: order.id, step: "collect", amount }, { onSuccess: () => setCollected(true) });
  };

  return (
    <Card className="grid gap-3">
      <h1 className="text-2xl font-bold">Go to the customer</h1>
      {(order.drop_lat == null || order.drop_lng == null) && order.customer_mobile && (
        <a className={buttonVariants({ size: "lg" })} href={`tel:${order.customer_mobile}`}>
          Call {order.customer_name || "the customer"}
        </a>
      )}
      <Directions lat={order.drop_lat} lng={order.drop_lng} announce={announce} />
      <div>
        <p className="font-bold">
          {order.customer_name} · {order.street}, {order.barangay}
        </p>
        <p className="text-muted">
          Landmark: {order.landmark}
          {order.delivery_note ? ` · ${order.delivery_note}` : ""}
        </p>
      </div>
      {!(order.drop_lat == null || order.drop_lng == null) && order.customer_mobile && (
        <a className="font-bold text-brand underline" href={`tel:${order.customer_mobile}`}>
          Call {order.customer_name || "the customer"}
        </a>
      )}
      {online ? (
        <p className="rounded-control bg-canvas p-3 text-lg">
          Paid online to the shop. Collect only the delivery fee:{" "}
          <span className="font-bold">{formatPeso(order.door_amount)}</span>.
        </p>
      ) : (
        <p className="rounded-control bg-canvas p-3 text-lg">
          Collect <span className="font-bold">{formatPeso(order.total)}</span>.{" "}
          The customer said they will pay with {formatPeso(order.bill)}: Give{" "}
          {formatPeso(order.change)} change.
        </p>
      )}
      {order.senior_pwd && <p className="font-bold">Check the Senior or PWD ID.</p>}
      {collected && needsDoorPhoto ? (
        <DoorPhoto order={order} onSaved={() => setDoorSaved(true)} />
      ) : collected ? (
        <Button
          size="lg"
          disabled={step.isPending || delivered}
          onClick={async () => {
            const answer = await confirm({
              title: "Mark this order Delivered?",
              body: `${order.customer_name || "The customer"} has the order and you collected the cash.`,
              confirmLabel: "Yes, delivered",
            });
            if (answer.ok) step.mutate({ id: order.id, step: "delivered" });
          }}
        >
          Mark Delivered
        </Button>
      ) : (
        <div className="grid gap-2">
          <Button
            size="lg"
            disabled={step.isPending}
            onClick={() => collect(online ? order.door_amount : order.bill)}
          >
            I collected {formatPeso(online ? order.door_amount : order.bill)}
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

/** UI1: the six steps of a delivery, so the rider always sees where they are. */
export const STEPS = [
  "Go to the shop",
  "Pay the shop",
  "Pickup photo",
  "Go to the customer",
  "Collect",
  "Delivered",
] as const;

/** Index of the current step (0-5) from the task. */
export function currentStep(order: Pick<Task, "status" | "has_pickup_photo">, paid: boolean): number {
  if (order.status === "ready") return paid ? 1 : 0;
  if (order.has_pickup_photo === false) return 2;
  return 3;
}

export function StepProgress({ current }: { current: number }) {
  const next = STEPS[current + 1];
  return (
    <nav aria-label="Delivery steps" className="grid gap-2.5 rounded-card border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-bold">
          Step {current + 1} of {STEPS.length}: {STEPS[current]}
        </p>
        {next && <p className="hidden text-xs text-muted min-[380px]:block">Next: {next}</p>}
      </div>
      <ol className="grid grid-cols-6 gap-1">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === current ? "step" : undefined}
            className={
              index < current
                ? "h-2 rounded-full bg-brand"
                : index === current
                  ? "h-2 rounded-full bg-brand/60"
                  : "h-2 rounded-full bg-line"
            }
          >
            <span className="sr-only">
              {label}
              {index < current ? " (done)" : ""}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function RiderTask() {
  const [photoSaved, setPhotoSaved] = useState(false);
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
        <h1 className="text-2xl font-bold">Tasks</h1>
        <SavedTaps steps={saved.map((entry) => entry.item.step)} />
        {/* UI38-4: say what's happening and what to do. */}
        <RiderEmpty
          icon={<Bike aria-hidden="true" className="size-6" />}
          title="No delivery right now."
          hint="Stay online to get offers."
          action={
            <Link href="/rider" className={buttonVariants({ variant: "secondary" })}>
              Go to Home
            </Link>
          }
        />
      </div>
    );
  }
  const queued: Queued = new Set(steps);

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_22rem] md:items-start">
      <SavedTaps steps={steps} />
      {order.status !== "failed" && (
        <div className="md:col-span-2">
          <StepProgress current={currentStep(order, queued.has("pickup"))} />
        </div>
      )}
      <div className="md:sticky md:top-24">
        <RiderRoute order={order} />
      </div>
      {order.status === "ready" ? (
        <AtShop order={order} queued={queued} />
      ) : order.status === "failed" ? (
        <ReturnCard order={order} />
      ) : order.has_pickup_photo === false ? (
        <PickupPhotoStep order={order} onSaved={() => setPhotoSaved(true)} />
      ) : (
        <AtDoor order={order} queued={queued} announce={photoSaved} />
      )}
      <Card className="grid gap-3">
        <h2 className="font-semibold">Checklist</h2>
        <ol className="grid gap-2.5 text-sm">
          {[
            `At pickup, hand over ${formatPeso(order.pickup_amount)}.`,
            order.payment_method === "online"
              ? `Collect ${formatPeso(order.door_amount)} at the door (paid online, fee only).`
              : `Collect ${formatPeso(order.total)} at the door and give the change.`,
            `Mark it Delivered. You keep ${formatPeso(order.delivery_fee ?? "0")}.`,
          ].map((line, index) => (
            <li key={line} className="flex items-start gap-3">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-strong">
                {index + 1}
              </span>
              <span>
                <span className="sr-only">{index + 1}. </span>
                {line}
              </span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
