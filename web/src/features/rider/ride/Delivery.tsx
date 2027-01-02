"use client";

/**
 * UI41-2: the delivery on Ride, one step at a time. Each step has one job:
 * the heading says it, the panel gives what's needed for it (place,
 * landmark, money), and the dock holds the one action. Money and proof
 * steps are swiped (or pressed twice), so a stray tap never records them.
 */
import { Camera, LoaderCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ApiError, errorMessage } from "@/api/client";
import { type Step, type Task, useDeliveryPhoto, usePickupPhoto, useRiderQueue, useTaskStep } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { OpenInMapApp } from "@/components/map/OpenInMapApp";
import { formatPeso } from "@/lib/money";

import { Directions } from "../Directions";
import { MessageButton } from "@/components/chat/RiderChat";

import { RiderRoute } from "../RiderRoute";
import { ActionDock, Panel, Readout, RiderColumns } from "../kit/layout";
import { SwipeToConfirm } from "../kit/SwipeToConfirm";
import { currentStep, StepHeader } from "./steps";

const SAVED: Record<Step["step"], string> = {
  pickup: "Paid the shop",
  collect: "Collected the cash",
  delivered: "Delivered",
  fail: "Something went wrong",
};

/** Taps saved without signal (S4-03.1), shown until they are sent. */
export function SavedTaps({ steps }: { steps: Step["step"][] }) {
  if (steps.length === 0) return null;
  return (
    <p role="status" className="rounded-control bg-sodium-soft px-4 py-3 text-sm font-semibold text-sodium-ink">
      Saved, will send when you have signal: {steps.map((name) => SAVED[name]).join(", ")}.
    </p>
  );
}

function usePreview(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}

/** The camera button in the dock: a big label around a hidden file input. */
function CameraButton({ label, onPick }: { label: string; onPick: (file: File | null) => void }) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center justify-center gap-3 rounded-dock bg-brand text-[1.0625rem] font-bold text-on-fill focus-within:ring-4 focus-within:ring-focus">
      <Camera aria-hidden="true" className="size-6" />
      Take a photo
      <input
        type="file"
        accept="image/*"
        capture="environment"
        aria-label={label}
        className="sr-only"
        onChange={(event) => onPick(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function Place({ title, name, lines, children }: { title: string; name: string; lines: (string | null | undefined)[]; children?: React.ReactNode }) {
  return (
    <Panel aria-label={title}>
      <div className="grid gap-1">
        <p className="text-sm font-semibold text-muted">{title}</p>
        <p className="text-[1.3125rem] leading-snug font-extrabold">{name}</p>
        {lines.filter(Boolean).map((line) => (
          <p key={line} className="text-[0.9375rem] text-muted">
            {line}
          </p>
        ))}
      </div>
      {children}
    </Panel>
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-12 justify-self-start px-1 font-semibold text-danger underline-offset-4 hover:underline"
      >
        Something went wrong
      </button>
    );
  }
  return (
    <Panel as="div">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          step.mutate({ id: order.id, step: "fail", reason, calls: Number(calls) || 0, waited: Number(waited) || 0 });
        }}
      >
        <Field label="What happened">
          <Select value={reason} onChange={(event) => setReason(event.target.value as typeof reason)}>
            {PROBLEMS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Calls made">
            <Input type="number" min={0} inputMode="numeric" value={calls} onChange={(e) => setCalls(e.target.value)} />
          </Field>
          <Field label="Minutes waited">
            <Input type="number" min={0} inputMode="numeric" value={waited} onChange={(e) => setWaited(e.target.value)} />
          </Field>
        </div>
        {step.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(step.error, "That did not work.")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="danger" disabled={step.isPending}>
            Bring the order back
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}

/** UI44-3: the rider's chat with this order's customer, while it is open. */
function CustomerChat({ order }: { order: Task }) {
  if (order.status !== "ready" && order.status !== "with_rider") return null;
  return <MessageButton side="rider" orderId={order.id} name={order.customer_name || "the customer"} unread={order.chat_unread ?? 0} />;
}

function OrderSummary({ order, chat }: { order: Task; chat: boolean }) {
  const online = order.payment_method === "online";
  return (
    <section aria-labelledby="this-order" className="grid gap-4 rounded-card bg-surface p-5">
      <div className="grid gap-0.5">
        <h2 id="this-order" className="text-lg font-bold">
          This order
        </h2>
        <p className="text-sm text-muted">
          Order #{order.id} from {order.shop_name}
        </p>
      </div>
      <dl className="grid gap-3 text-[0.9375rem]">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">Pay the shop</dt>
          <dd className="r-num font-bold">{formatPeso(online ? "0" : order.pickup_amount)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">Collect at the door</dt>
          <dd className="r-num font-bold">{formatPeso(online ? order.door_amount : order.total)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
          <dt className="font-semibold">You earn</dt>
          <dd className="r-num text-[1.3125rem] font-extrabold text-brand-strong">{formatPeso(order.delivery_fee ?? "0")}</dd>
        </div>
      </dl>
      {chat && <CustomerChat order={order} />}
      <Link href="/rider/support" className="font-semibold text-brand underline-offset-4 hover:underline">
        Need help?
      </Link>
    </section>
  );
}

export function Delivery({ order, onDelivered }: { order: Task; onDelivered: (fee: string) => void }) {
  const step = useTaskStep();
  const pickupPhoto = usePickupPhoto();
  const doorPhoto = useDeliveryPhoto();
  const saved = useRiderQueue();
  const queued = new Set(saved.filter((entry) => entry.item.id === order.id).map((entry) => entry.item.step));
  const [paidNow, setPaid] = useState(false);
  const [collectedNow, setCollected] = useState(false);
  const [photoSaved, setPhotoSaved] = useState(false);
  const [doorSaved, setDoorSaved] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = usePreview(photo);
  const [other, setOther] = useState<string | null>(null);

  const online = order.payment_method === "online";
  const paid = paidNow || queued.has("pickup");
  const collected = collectedNow || queued.has("collect");
  const failed = order.status === "failed";
  const current = currentStep(order, { paid, collected });
  const needsDoorPhoto = Boolean(order.delivery_photo_required) && !order.has_delivery_photo && !doorSaved;
  const due = online ? order.door_amount : order.bill;
  const received = other !== null && Number(other) > 0 ? (Number(other) || 0).toFixed(2) : due;
  const photoOffline = pickupPhoto.isError && !(pickupPhoto.error instanceof ApiError);
  const call = order.customer_mobile ? (
    <a
      href={`tel:${order.customer_mobile}`}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-soft px-5 font-bold text-brand-strong"
    >
      <Phone aria-hidden="true" className="size-5" />
      Call {order.customer_name || "the customer"}
    </a>
  ) : null;

  const photoDock = (label: string, upload: typeof pickupPhoto, onSaved: () => void) =>
    preview ? (
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button variant="secondary" className="min-h-16 rounded-dock" onClick={() => setPhoto(null)} disabled={upload.isPending}>
          Retake
        </Button>
        <Button
          className="min-h-16 rounded-dock text-[1.0625rem]"
          disabled={upload.isPending}
          onClick={() =>
            photo &&
            upload.mutate(
              { id: order.id, photo },
              {
                onSuccess: () => {
                  setPhoto(null);
                  onSaved();
                },
              },
            )
          }
        >
          {upload.isPending ? "Sending…" : "Use this photo"}
        </Button>
      </div>
    ) : (
      <CameraButton label={label} onPick={setPhoto} />
    );

  let main: React.ReactNode;
  let dock: React.ReactNode;

  if (failed) {
    main = (
      <>
        <h1 className="text-[1.625rem] leading-tight font-extrabold">Return to the shop</h1>
        <Place
          title="Bring the items back to"
          name={order.shop_name}
          lines={[`${order.shop_street}, ${order.shop_barangay}`, order.shop_landmark && `Landmark: ${order.shop_landmark}`]}
        >
          <OpenInMapApp lat={order.shop_lat} lng={order.shop_lng} label={order.shop_name} />
        </Place>
        <p className="rounded-card bg-surface p-5 text-[1.0625rem]">
          Give the items back. The shop refunds you {formatPeso(order.pickup_amount)} plus the return fee, then this delivery closes.
        </p>
      </>
    );
    dock = <p className="px-3 py-4 text-center font-semibold text-muted">Waiting for the shop to take the items back.</p>;
  } else if (current <= 1) {
    main = (
      <>
        <Place
          title="Pick up at"
          name={order.shop_name}
          lines={[`${order.shop_street}, ${order.shop_barangay}`, order.shop_landmark && `Landmark: ${order.shop_landmark}`]}
        >
          <OpenInMapApp lat={order.shop_lat} lng={order.shop_lng} label={order.shop_name} />
        </Place>
        <Panel aria-label="Money at the shop">
          {online ? (
            <p className="text-[1.0625rem] font-semibold">Paid online. You pay the shop nothing.</p>
          ) : (
            <Readout label="Pay the shop" value={formatPeso(order.pickup_amount)} size="lg" tone="sodium" />
          )}
          <p className="text-muted">Show Order #{order.id} at the counter.</p>
        </Panel>
      </>
    );
    dock =
      current === 0 ? (
        <SwipeToConfirm
          label={online ? "I'm at the shop" : `Paid the shop ${formatPeso(order.pickup_amount)}`}
          disabled={step.isPending}
          onConfirm={() => step.mutate({ id: order.id, step: "pickup" }, { onSuccess: () => setPaid(true) })}
        />
      ) : (
        <p className="flex items-center justify-center gap-2 px-3 py-4 text-center font-semibold">
          <LoaderCircle aria-hidden="true" className="size-5 shrink-0 text-brand motion-safe:animate-spin" />
          Paid. Waiting for the shop to confirm it got the cash.
        </p>
      );
  } else if (current === 2) {
    main = (
      <Panel>
        <p className="text-[1.0625rem]">
          The shop confirmed your cash. Take a clear photo of the order as proof of pickup before you go to {order.customer_name || "the customer"}.
        </p>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview
          <img src={preview} alt="Pickup photo preview" className="max-h-80 w-full rounded-control bg-canvas object-contain" />
        )}
        {pickupPhoto.isError && (
          <p role="alert" className="font-semibold text-danger">
            {photoOffline
              ? "No signal: the photo was not sent. Keep it and tap Use this photo again when you are back online."
              : errorMessage(pickupPhoto.error, "The photo could not be sent. Try again.")}
          </p>
        )}
      </Panel>
    );
    dock = photoDock("Photo of the order", pickupPhoto, () => setPhotoSaved(true));
  } else if (current === 3) {
    main = (
      <>
        <Directions lat={order.drop_lat} lng={order.drop_lng} announce={photoSaved} />
        <Place
          title="Drop off at"
          name={order.customer_name || "The customer"}
          lines={[
            [order.street, order.barangay].filter(Boolean).join(", "),
            order.landmark && `Landmark: ${order.landmark}`,
            order.delivery_note && `Note: ${order.delivery_note}`,
          ]}
        >
          {/* UI44-3: at the door, call or message (one-tap quick replies). */}
          <div className="flex flex-wrap gap-2">
            {call}
            <CustomerChat order={order} />
          </div>
        </Place>
        <section aria-label="Money at the door" className="grid gap-4 rounded-card bg-surface p-5">
          <Readout
            label={online ? "Collect the delivery fee" : "Collect"}
            value={formatPeso(online ? order.door_amount : order.total)}
            size="lg"
            tone="sodium"
          />
          {online ? (
            <p className="text-muted">Paid online to the shop. Collect only the delivery fee.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 border-t border-line pt-4">
              <Readout label="They pay with" value={formatPeso(order.bill)} size="sm" />
              <Readout label="Give change" value={formatPeso(order.change)} size="sm" />
            </div>
          )}
          {order.senior_pwd && <p className="font-bold">Check the Senior or PWD ID.</p>}
          {other === null ? (
            <button
              type="button"
              onClick={() => setOther("")}
              className="min-h-12 justify-self-start font-semibold text-brand underline-offset-4 hover:underline"
            >
              The customer paid a different amount
            </button>
          ) : (
            <Field label="Amount received" hint="The swipe below records this amount.">
              <Input inputMode="decimal" className="r-num h-14 text-xl" value={other} onChange={(e) => setOther(e.target.value)} />
            </Field>
          )}
        </section>
        <ProblemForm order={order} />
      </>
    );
    dock = (
      <SwipeToConfirm
        label={`Collected ${formatPeso(received)}`}
        disabled={step.isPending}
        onConfirm={() => step.mutate({ id: order.id, step: "collect", amount: received }, { onSuccess: () => setCollected(true) })}
      />
    );
  } else {
    main = (
      <Panel>
        <p className="text-[1.0625rem]">
          {needsDoorPhoto ? "Photograph the package at the door, not the customer." : "Hand over the order, then mark it delivered."}
        </p>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview
          <img src={preview} alt="Delivery photo preview" className="max-h-72 w-full rounded-control bg-canvas object-contain" />
        )}
        {doorPhoto.isError && (
          <p role="alert" className="font-semibold text-danger">
            {errorMessage(doorPhoto.error, "The photo could not be sent. Try again.")}
          </p>
        )}
      </Panel>
    );
    dock = needsDoorPhoto ? (
      photoDock("Photo at the door", doorPhoto, () => setDoorSaved(true))
    ) : (
      <SwipeToConfirm
        label="Mark delivered"
        disabled={step.isPending || queued.has("delivered")}
        onConfirm={() => step.mutate({ id: order.id, step: "delivered" }, { onSuccess: () => onDelivered(order.delivery_fee ?? "0") })}
      />
    );
  }

  return (
    <RiderColumns aside={<OrderSummary order={order} chat={current !== 3} />}>
      {!failed && <StepHeader current={current} />}
      {main}
      {!failed && current !== 2 && current !== 4 && <RiderRoute order={order} />}
      <ActionDock>
        <SavedTaps steps={[...queued]} />
        {step.isError && (
          <p role="alert" className="px-2 text-sm font-semibold text-danger">
            {errorMessage(step.error, "That did not work. Try again.")}
          </p>
        )}
        {dock}
      </ActionDock>
    </RiderColumns>
  );
}
