"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { CartAddition, MenuItem } from "../../components/MenuItemCard";
import { QuantityControl } from "../../components/QuantityControl";
import styles from "./storefront.module.css";

type ItemSheetDialogProps = {
  item: MenuItem | null;
  onClose: () => void;
  onAddToCart: (addition: CartAddition) => void;
};

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function ItemSheetDialog({ item, onClose, onAddToCart }: ItemSheetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const selectedOptions = (item?.options ?? []).filter((option) =>
    selectedOptionIds.includes(option.id),
  );
  const unitPrice =
    (item?.price ?? 0) +
    selectedOptions.reduce((total, option) => total + option.price, 0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (item && !dialog.open) {
      setQuantity(1);
      setNote("");
      setSelectedOptionIds([]);
      dialog.showModal();
      dialog.querySelector<HTMLButtonElement>("[data-dialog-initial-focus]")?.focus();
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item]);

  if (!item) return <dialog ref={dialogRef} className={styles.itemDialog} />;

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <dialog
      className={styles.itemDialog}
      ref={dialogRef}
      aria-labelledby="item-sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
    >
      <section className={styles.itemSheet}>
        <div className={styles.sheetHandle} aria-hidden="true" />
        <button
          className={styles.closeButton}
          type="button"
          aria-label="Close item details"
          data-dialog-initial-focus
          onClick={close}
        >
          ×
        </button>
        <div className={styles.sheetArtwork} aria-hidden="true">
          {item.imageSrc ? (
            <Image
              src={item.imageSrc}
              alt=""
              width={item.imageWidth ?? 500}
              height={item.imageHeight ?? 500}
              sizes="(max-width: 480px) calc(100vw - 2.5rem), 27.5rem"
            />
          ) : item.initials}
        </div>
        <p className={styles.sheetEyebrow}>Kanto Eats · Rice meals</p>
        <h2 id="item-sheet-title">{item.name}</h2>
        <p className={styles.sheetDescription}>{item.description}</p>
        <div className={styles.sheetPriceRow}>
          <span>Unit price</span>
          <strong>{peso.format(unitPrice)}</strong>
        </div>
        {item.options?.length ? (
          <fieldset className={styles.optionGroup}>
            <legend>Make it yours</legend>
            {item.options.map((option) => {
              const checked = selectedOptionIds.includes(option.id);
              return (
                <label className={styles.optionRow} key={option.id}>
                  <input
                    checked={checked}
                    type="checkbox"
                    onChange={() =>
                      setSelectedOptionIds((current) =>
                        checked
                          ? current.filter((id) => id !== option.id)
                          : [...current, option.id],
                      )
                    }
                  />
                  <span>{option.name}</span>
                  <strong>+{peso.format(option.price)}</strong>
                </label>
              );
            })}
          </fieldset>
        ) : null}
        <label className={styles.noteLabel} htmlFor="item-note">
          Add a note <span>(optional)</span>
        </label>
        <textarea
          className={styles.noteInput}
          id="item-note"
          maxLength={140}
          placeholder="Any special requests?"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <div className={styles.sheetFooter}>
          <QuantityControl
            value={quantity}
            min={1}
            label={`${item.name} quantity`}
            onChange={setQuantity}
          />
          <button
            className={styles.addToCartButton}
            type="button"
            onClick={() => {
              onAddToCart({
                item,
                quantity,
                note: note.trim(),
                options: selectedOptions,
                unitPrice,
                totalPrice: unitPrice * quantity,
              });
              close();
            }}
          >
            Add · {peso.format(unitPrice * quantity)}
          </button>
        </div>
      </section>
    </dialog>
  );
}
