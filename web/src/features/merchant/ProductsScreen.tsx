"use client";

/**
 * M2a/M2b Products (S2-04.2): the list with an available switch per
 * product, and the add/edit form with options. Desktop: a two-column grid.
 */
import { useState } from "react";

import { type PhotoChoice, PhotoPicker } from "./PhotoPicker";

import { errorMessage } from "@/api/client";
import {
  type Product,
  useMerchantProducts,
  useRemoveProductPhoto,
  useSaveProduct,
  useUploadProductPhoto,
} from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

type OptionRow = { name: string; price_change: string };

function toMoney(value: string): string {
  const number = Number(value || "0");
  return Number.isFinite(number) ? number.toFixed(2) : value;
}

function ProductForm({ product, onClose }: { product?: Product; onClose: () => void }) {
  const save = useSaveProduct();
  const upload = useUploadProductPhoto();
  const removePhoto = useRemoveProductPhoto();
  const [photo, setPhoto] = useState<PhotoChoice>(null);
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product?.price ?? "");
  const [section, setSection] = useState(product?.section ?? "");
  const [eligible, setEligible] = useState(product?.discount_eligible ?? false);
  const [options, setOptions] = useState<OptionRow[]>(
    (product?.options ?? []).map((option) => ({
      name: option.name,
      price_change: option.price_change,
    })),
  );

  const setOption = (index: number, change: Partial<OptionRow>) =>
    setOptions((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  return (
    <Dialog title={product ? "Edit product" : "Add product"} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            {
              id: product?.id,
              body: {
                name,
                price: toMoney(price),
                section,
                discount_eligible: eligible,
                options: options
                  .filter((row) => row.name.trim())
                  .map((row) => ({ name: row.name.trim(), price_change: toMoney(row.price_change) })),
              },
            },
            {
              // M3: the photo goes up once the product is saved (a new
              // product needs its id first).
              onSuccess: async (saved) => {
                try {
                  if (photo instanceof File) {
                    await upload.mutateAsync({ id: saved.id, photo });
                  } else if (photo === "remove" && product?.photo_url) {
                    await removePhoto.mutateAsync(saved.id);
                  }
                  onClose();
                } catch {
                  // The error shows below; the product itself was saved.
                }
              },
            },
          );
        }}
      >
        <Field label="Name">
          <Input required value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Price">
          <Input
            required
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
        <PhotoPicker
          label="Photo"
          current={product?.photo_url}
          choice={photo}
          onChange={setPhoto}
        />
        <Field label="Section (like Mains or Drinks)">
          <Input value={section} onChange={(event) => setSection(event.target.value)} />
        </Field>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(event) => setEligible(event.target.checked)}
            className="size-4 accent-brand"
          />
          Senior/PWD discount applies
        </label>
        <fieldset className="grid gap-2">
          <legend className="font-bold">Options</legend>
          {options.map((row, index) => (
            <div key={index} className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
              <Field label={`Option ${index + 1} name`}>
                <Input
                  value={row.name}
                  onChange={(event) => setOption(index, { name: event.target.value })}
                />
              </Field>
              <Field label={`Option ${index + 1} price change`}>
                <Input
                  inputMode="decimal"
                  value={row.price_change}
                  onChange={(event) => setOption(index, { price_change: event.target.value })}
                />
              </Field>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove option ${index + 1}`}
                onClick={() => setOptions((rows) => rows.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setOptions((rows) => [...rows, { name: "", price_change: "0" }])}
          >
            Add option
          </Button>
        </fieldset>
        {save.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(save.error, "The product could not be saved. Check the price.")}
          </p>
        )}
        {(upload.isError || removePhoto.isError) && (
          <p role="alert" className="text-danger">
            {errorMessage(
              upload.error ?? removePhoto.error,
              "The product was saved, but the photo could not be. Try another photo.",
            )}
          </p>
        )}
        <Button type="submit" disabled={save.isPending || upload.isPending || removePhoto.isPending}>
          Save
        </Button>
      </form>
    </Dialog>
  );
}

export function ProductsScreen() {
  const products = useMerchantProducts();
  const save = useSaveProduct();
  const [editing, setEditing] = useState<Product | "new" | null>(null);

  return (
    <section aria-labelledby="products-heading" className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 id="products-heading" className="text-2xl font-bold">
          Products
        </h1>
        <Button onClick={() => setEditing("new")}>Add product</Button>
      </div>
      {products.isPending && <LoadingState />}
      {products.isError && (
        <ErrorState message="Products could not be loaded." onRetry={() => void products.refetch()} />
      )}
      {products.data?.length === 0 && (
        <EmptyState title="No products yet. Add what you sell." />
      )}
      <ul className="grid gap-2 md:grid-cols-2">
        {products.data?.map((product) => (
          <li key={product.id}>
            <Card className="flex items-center justify-between gap-3 p-4">
              <button type="button" className="text-left" onClick={() => setEditing(product)}>
                <span className="block font-bold">{product.name}</span>
                <span className="text-sm text-muted">
                  {formatPeso(product.price)}
                  {product.section ? ` · ${product.section}` : ""}
                </span>
              </button>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`${product.name} available`}
                  checked={product.available !== false}
                  onChange={(event) =>
                    save.mutate({ id: product.id, body: { available: event.target.checked } })
                  }
                  className="size-4 accent-brand"
                />
                Available
              </label>
            </Card>
          </li>
        ))}
      </ul>
      {editing && (
        <ProductForm
          product={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
