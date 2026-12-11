"use client";

/** C2b: options, quantity and a note for one product, then add to cart. */
import { useState } from "react";

import type { Product } from "@/api/catalog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { Photo } from "@/components/ui/photo";
import { fromCentavos, formatPeso, toCentavos } from "@/lib/money";

export type ItemChoice = {
  optionIds: number[];
  optionNames: string[];
  unitPrice: string;
  quantity: number;
  note: string;
};

type ItemSheetProps = {
  product: Product;
  onAdd: (choice: ItemChoice) => void;
  onClose: () => void;
};

export function ItemSheet({ product, onAdd, onClose }: ItemSheetProps) {
  const [picked, setPicked] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");

  const options = product.options ?? [];
  const chosen = options.filter((option) => picked.includes(option.id));
  const unit =
    toCentavos(product.price) +
    chosen.reduce((sum, option) => sum + toCentavos(option.price_change), 0);

  const toggle = (id: number) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  return (
    <Dialog title={product.name} onClose={onClose}>
      <div className="grid gap-4">
        <Photo src={product.photo_url} alt={product.name} label="Product photo" className="h-48" placeholderClassName="h-36" sizes="(min-width: 768px) 32rem, 100vw" />
        {product.description && <p className="text-muted">{product.description}</p>}

        {options.length > 0 && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-bold">Options</legend>
            {options.map((option) => (
              <label
                key={option.id}
                className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={picked.includes(option.id)}
                    onChange={() => toggle(option.id)}
                    className="size-4 accent-brand"
                  />
                  {option.name}
                </span>
                <span className="text-sm text-muted">
                  {toCentavos(option.price_change) >= 0 ? "+" : "−"}
                  {formatPeso(Math.abs(Number(option.price_change)))}
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <Field label="Note for the shop">
          <Textarea
            rows={2}
            maxLength={200}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2" role="group" aria-label="Quantity">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              disabled={quantity <= 1}
            >
              Less
            </Button>
            <span aria-live="polite" className="min-w-8 text-center font-bold">
              {quantity}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setQuantity((value) => value + 1)}
            >
              More
            </Button>
          </div>
          <Button
            onClick={() =>
              onAdd({
                optionIds: chosen.map((option) => option.id),
                optionNames: chosen.map((option) => option.name),
                unitPrice: fromCentavos(unit),
                quantity,
                note: note.trim(),
              })
            }
          >
            Add to cart · {formatPeso(fromCentavos(unit * quantity))}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
