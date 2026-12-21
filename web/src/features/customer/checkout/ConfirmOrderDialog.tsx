"use client";

/**
 * C2 Confirm your order: everything the customer is about to send, in one
 * place, before the order is placed. Full screen on phones, a centered
 * dialog on desktop. Confirm and place sends it (once); Edit goes back.
 */
import { errorMessage } from "@/api/client";
import type { MapConfig } from "@/components/map/config";
import { type MapDriver, MapPin, type MapPoint } from "@/components/map/MapPin";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { CartItem } from "@/features/customer/cart/store";
import { formatPeso } from "@/lib/money";

import { CashBox } from "./CashBox";

type Amounts = Parameters<typeof CashBox>[0]["quote"];

type ConfirmOrderDialogProps = {
  details: { name: string; barangay: string; street: string; landmark: string; note?: string };
  mobile: string;
  shopName: string;
  items: CartItem[];
  quote: Amounts;
  bill: string;
  change: string;
  seniorPwd: boolean;
  pin: MapPoint | null;
  mapDriver?: MapDriver;
  mapConfig?: MapConfig;
  placing: boolean;
  error: unknown;
  onEdit: () => void;
  onConfirm: () => void;
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}

export function ConfirmOrderDialog({
  details,
  mobile,
  shopName,
  items,
  quote,
  bill,
  change,
  seniorPwd,
  pin,
  mapDriver,
  mapConfig,
  placing,
  error,
  onEdit,
  onConfirm,
}: ConfirmOrderDialogProps) {
  return (
    <Dialog
      title="Confirm your order"
      onClose={onEdit}
      className="h-full max-h-none rounded-none md:h-auto md:max-h-[90vh] md:max-w-xl md:rounded-card"
    >
      <div className="grid gap-5">
        <section aria-label="Delivery" className="grid gap-3">
          <dl className="grid gap-3 sm:grid-cols-2">
            <Row label="Name">{details.name}</Row>
            <Row label="Mobile">{mobile}</Row>
            <Row label="Address">{`${details.street}, ${details.barangay}`}</Row>
            <Row label="Landmark">{details.landmark}</Row>
            {details.note && <Row label="Note for the rider">{details.note}</Row>}
          </dl>
          {pin ? (
            <div className="h-40">
              <MapPin
                driver={mapDriver}
                config={mapConfig}
                center={pin}
                pin={pin}
                onPinChange={() => undefined}
                readOnly
              />
            </div>
          ) : (
            <p className="text-sm text-muted">No pin: the rider uses the address and landmark.</p>
          )}
        </section>

        <section aria-label="Items" className="grid gap-1">
          <h3 className="font-bold">{shopName}</h3>
          <ul className="text-sm">
            {items.map((item) => (
              <li key={item.key}>
                {`${item.quantity} × ${item.name}${
                  item.optionNames.length > 0 ? ` (${item.optionNames.join(", ")})` : ""
                }`}
              </li>
            ))}
          </ul>
        </section>

        <CashBox quote={quote} />

        <dl className="grid gap-1">
          <div className="flex justify-between">
            <dt>Your bill</dt>
            <dd className="font-bold">{formatPeso(bill)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Your change</dt>
            <dd className="font-bold">{formatPeso(change)}</dd>
          </div>
        </dl>
        {seniorPwd && (
          <p className="rounded-control bg-canvas p-3 text-sm">
            Senior/PWD discount claimed: show your ID to the rider at the door.
          </p>
        )}

        {Boolean(error) && (
          <p role="alert" className="text-danger">
            {errorMessage(error, "The order could not be placed. Try again.")}
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={onEdit} disabled={placing}>
            Edit
          </Button>
          <Button onClick={onConfirm} disabled={placing}>
            {placing ? "Placing…" : "Confirm and place"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
