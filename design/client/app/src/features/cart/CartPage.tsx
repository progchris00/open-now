"use client";

import Link from "next/link";
import Image from "next/image";
import { ScreenHeader } from "../../components/ScreenHeader";
import { QuantityControl } from "../../components/QuantityControl";
import { useCart } from "./CartProvider";
import styles from "./cart.module.css";

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function CartPage() {
  const cart = useCart();
  const deliveryFee = cart.itemCount ? 35 : 0;
  const serviceFee = cart.itemCount ? 5 : 0;
  const total = cart.subtotal + deliveryFee + serviceFee;

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <ScreenHeader title="Your cart" backTo="/" />
        <section className={styles.storeHeading}>
          <Image className={styles.storeMark} src="/assets/restaurant-logos/kanto-eats.png" alt="" width={72} height={72} />
          <div>
            <p className={styles.eyebrow}>Your order from</p>
            <h2>Kanto Eats</h2>
          </div>
          <Link className={styles.textLink} href="/">Add items</Link>
        </section>

        {cart.lines.length ? (
          <>
            <section className={styles.lines} aria-label="Items in your cart">
              {cart.lines.map((line) => (
                <article className={styles.line} key={line.lineId}>
                  {line.item.imageSrc ? <Image className={styles.lineImage} src={line.item.imageSrc} alt="" width={88} height={88} sizes="4rem" /> : null}
                  <div className={styles.lineCopy}>
                    <h3>{line.item.name}</h3>
                    {line.options.length ? (
                      <p>{line.options.map((option) => option.name).join(", ")}</p>
                    ) : null}
                    {line.note ? <p>Note: {line.note}</p> : null}
                    <strong>{peso.format(line.totalPrice)}</strong>
                  </div>
                  <QuantityControl
                    label={`${line.item.name} quantity`}
                    value={line.quantity}
                    min={0}
                    onChange={(quantity) => {
                      if (quantity === 0) cart.removeLine(line.lineId);
                      else cart.setLineQuantity(line.lineId, quantity);
                    }}
                  />
                  <button
                    className={styles.removeButton}
                    aria-label={`Remove ${line.item.name} from cart`}
                    type="button"
                    onClick={() => cart.removeLine(line.lineId)}
                  >
                    Remove
                  </button>
                </article>
              ))}
            </section>
            <section className={styles.summary} aria-label="Order summary">
              <div><span>Subtotal</span><strong>{peso.format(cart.subtotal)}</strong></div>
              <div><span>Delivery fee <small>(base + per km)</small></span><strong>{peso.format(deliveryFee)}</strong></div>
              <div><span>Service fee</span><strong>{peso.format(serviceFee)}</strong></div>
              <div className={styles.totalRow}><span>Total</span><strong>{peso.format(total)}</strong></div>
            </section>
            <Link className={styles.primaryButton} href="/checkout/review">
              Continue to checkout <span>{peso.format(total)}</span>
            </Link>
          </>
        ) : (
          <section className={styles.emptyState}>
            <span className={styles.emptyMark} aria-hidden="true">＋</span>
            <h2>Your cart is empty</h2>
            <p>Add a few dishes from Kanto Eats to get started.</p>
            <Link className={styles.primaryButton} href="/">Browse menu</Link>
          </section>
        )}
      </div>
    </main>
  );
}
