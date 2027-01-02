"use client";

/**
 * Shop change screen (S3-03.2): before preparing, the shop marks an item
 * that ran out and may offer a replacement from its own menu. The customer
 * answers in the app; preparing waits for the answer.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type OrderChange,
  type ShopOrder,
  useMerchantProducts,
  useProposeChange,
} from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { formatPeso } from "@/lib/money";

export function pendingChanges(order: { changes?: OrderChange[] }): OrderChange[] {
  return (order.changes ?? []).filter((change) => change.status === "pending");
}

export function PendingChanges({ order }: { order: ShopOrder }) {
  const pending = pendingChanges(order);
  if (pending.length === 0) return null;
  return (
    <ul className="grid gap-1 rounded-control bg-warning-soft p-2 text-sm text-warning">
      {pending.map((change) => (
        <li key={change.id}>
          Waiting for the customer to answer: {change.item_name}
          {change.replacement_name ? ` → ${change.replacement_name}` : " (remove)"}
        </li>
      ))}
    </ul>
  );
}

function ChangeForm({ order, onDone }: { order: ShopOrder; onDone: () => void }) {
  const products = useMerchantProducts();
  const propose = useProposeChange(order.id);
  const waiting = new Set(pendingChanges(order).map((change) => change.item));
  const items = order.items.filter((item) => !waiting.has(item.id));
  const [item, setItem] = useState(String(items[0]?.id ?? ""));
  const [replacement, setReplacement] = useState("");
  const [note, setNote] = useState("");
  const current = order.items.find((line) => String(line.id) === item);
  const choices = (products.data ?? []).filter(
    (product) => product.available !== false && product.name !== current?.name,
  );

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        propose.mutate(
          {
            item: Number(item),
            replacement: replacement ? Number(replacement) : null,
            note: note.trim(),
          },
          { onSuccess: onDone },
        );
      }}
    >
      <Field label="Which item">
        <Select required value={item} onChange={(e) => setItem(e.target.value)}>
          {items.map((line) => (
            <option key={line.id} value={String(line.id)}>
              {line.quantity} × {line.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Offer instead (optional)">
        <Select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
          <option value="">No replacement: remove it</option>
          {choices.map((product) => (
            <option key={product.id} value={String(product.id)}>
              {product.name} · {formatPeso(product.price)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note for the customer (optional)">
        <Input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {propose.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(propose.error, "The change was not sent.")}
        </p>
      )}
      <Button type="submit" disabled={propose.isPending || items.length === 0}>
        Send to the customer
      </Button>
    </form>
  );
}

export function ItemRanOut({ order }: { order: ShopOrder }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        An item ran out
      </Button>
      {open && (
        <Dialog title="An item ran out" onClose={() => setOpen(false)}>
          <ChangeForm order={order} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}
