"use client";

import Link from "next/link";
import { useState } from "react";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";
import { useCart } from "./CartProvider";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

export function CheckoutReviewPage() {
  const cart = useCart();
  const [billSelection, setBillSelection] = useState("exact");
  const [otherBill, setOtherBill] = useState("");
  const [seniorOrPwd, setSeniorOrPwd] = useState(false);
  const [notice, setNotice] = useState("");
  const deliveryFee = cart.itemCount ? 35 : 0;
  const serviceFee = cart.itemCount ? 5 : 0;
  const total = cart.subtotal + deliveryFee + serviceFee;
  const billAmount = billSelection === "exact" ? total : billSelection === "500" ? 500 : billSelection === "1000" ? 1000 : Number(otherBill) || 0;
  const change = Math.max(0, billAmount - total);

  return (
    <PreviewPageFrame title="Review and place" backTo="/cart">
      <section className={styles.intro}>
        <p className={styles.eyebrow}>Cash on delivery</p>
        <h2>Review your order</h2>
        <p>Check the shop, delivery address, and cash before placing your order.</p>
      </section>

      <section className={styles.reviewCard}>
        <div className={styles.sectionHeading}><h2>Shop and items</h2><Link href="/cart">Edit</Link></div>
        <p className={styles.reviewShopName}>Kanto Eats</p>
        {cart.lines.length ? cart.lines.map((line) => (
          <div className={styles.reviewLine} key={line.lineId}>
            <span>{line.quantity} × {line.item.name}{line.options.length ? <small>{line.options.map((option) => option.name).join(", ")}</small> : null}</span>
            <strong>{peso.format(line.totalPrice)}</strong>
          </div>
        )) : <p>Your cart is empty. <Link href="/">Browse the menu</Link></p>}
      </section>

      <section className={styles.reviewCard}>
        <div className={styles.sectionHeading}><h2>Deliver to</h2><Link href="/delivery-details">Edit</Link></div>
        <p>{cart.deliveryAddress || "Add your name, mobile number, and address."}</p>
        {cart.deliveryInstructions ? <p className={styles.reviewSubtext}>Note for rider: {cart.deliveryInstructions}</p> : null}
      </section>

      <section className={styles.paymentSummary} aria-label="Payment summary">
        <h2>Payment summary</h2>
        <ReviewAmount label="Subtotal" value={peso.format(cart.subtotal)} />
        <ReviewAmount label="Delivery fee" value={peso.format(deliveryFee)} />
        <ReviewAmount label="Service fee" value={peso.format(serviceFee)} />
        <ReviewAmount label="Total · Pay in cash" value={peso.format(total)} strong />
      </section>

      <fieldset className={styles.billPicker}>
        <legend>Your bill</legend>
        <div className={styles.billOptions}>
          {[["exact", "Exact amount"], ["500", "₱500"], ["1000", "₱1,000"], ["other", "Other"]].map(([value, label]) => (
            <label className={billSelection === value ? styles.billOptionSelected : styles.billOption} key={value}>
              <input checked={billSelection === value} name="bill" onChange={() => setBillSelection(value)} type="radio" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {billSelection === "other" ? <label className={styles.otherBillLabel} htmlFor="other-bill">Enter your bill amount<input className={styles.field} id="other-bill" inputMode="numeric" min={total} onChange={(event) => setOtherBill(event.target.value.replace(/\D/g, ""))} placeholder="₱1,000" type="number" value={otherBill} /></label> : null}
        <p className={styles.changePreview}>Your change: <strong>{billAmount >= total ? peso.format(change) : "Enter a bill amount at least equal to the total"}</strong></p>
      </fieldset>

      <label className={styles.seniorOption}>
        <input checked={seniorOrPwd} onChange={(event) => setSeniorOrPwd(event.target.checked)} type="checkbox" />
        <span><strong>Senior or PWD</strong><small>Show your ID to the rider at the door.</small></span>
      </label>
      <p className={styles.cancelNote}>Free to cancel until the shop starts preparing.</p>
      <button className={styles.placeOrderButton} disabled={!cart.itemCount || !cart.deliveryAddress || billAmount < total} onClick={() => setNotice("Order placement is not connected in this preview.")} type="button">Place order · cash on delivery</button>
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
    </PreviewPageFrame>
  );
}

function ReviewAmount({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={strong ? styles.reviewAmountStrong : styles.reviewAmount}><span>{label}</span><strong>{value}</strong></div>;
}
