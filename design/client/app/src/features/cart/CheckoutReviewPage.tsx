"use client";

import Link from "next/link";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";
import { useCart } from "./CartProvider";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
export function CheckoutReviewPage() {
  const cart = useCart();
  return (
    <PreviewPageFrame title="Review order" backTo="/cart">
      <section className={styles.intro}><p className={styles.eyebrow}>Kanto Eats</p><h2>Review order</h2><p>Check your items and delivery details before placing an order.</p></section>
      <section className={styles.reviewCard}><div className={styles.sectionHeading}><h2>Shop and items</h2><Link href="/cart">Edit</Link></div>{cart.lines.length ? cart.lines.map((line) => <div className={styles.reviewLine} key={line.lineId}><span>{line.quantity} × {line.item.name}</span><strong>{peso.format(line.totalPrice)}</strong></div>) : <p>Your cart is empty. <Link href="/">Browse the menu</Link></p>}<div className={styles.reviewLine}><strong>Subtotal</strong><strong>{peso.format(cart.subtotal)}</strong></div></section>
      <section className={styles.reviewCard}><div className={styles.sectionHeading}><h2>Delivery details</h2><Link href="/delivery-details">Edit</Link></div><p>{cart.deliveryAddress || "Add a delivery address to continue."}</p>{cart.deliveryInstructions ? <p>Instructions: {cart.deliveryInstructions}</p> : null}</section>
      <button className={styles.primaryButton} disabled={!cart.itemCount || !cart.deliveryAddress} type="button">Place order</button>
      <p className={styles.helpText}>Order placement is not connected in this preview.</p>
    </PreviewPageFrame>
  );
}
