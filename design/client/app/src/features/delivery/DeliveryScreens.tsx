"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormField } from "../../components/FormField";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";

import { useCart } from "../cart/CartProvider";
export type DeliveryScreenKind = "delivery-details" | "order-status" | "delivered" | "rider-arrived" | "order-states" | "unusual-activity";
export function DeliveryScreen({ kind, entityId }: { kind: DeliveryScreenKind; entityId: string }) {
 const [address, setAddress] = useState(""); const [deliveryInstructions, setDeliveryInstructions] = useState(""); const [status, setStatus] = useState(""); const [confirmed, setConfirmed] = useState(false); const [fullName, setFullName] = useState(""); const [phone, setPhone] = useState(""); const [barangay, setBarangay] = useState(""); const [landmark, setLandmark] = useState(""); const cart = useCart();
 function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) { event.preventDefault(); setStatus(text); }
  if (kind === "delivery-details") {
    return (
      <PreviewPageFrame title="Delivery details" backTo="/cart">
        <section className={styles.intro}><p className={styles.eyebrow}>Your delivery address</p><h2>Where should we deliver?</h2><p>Add the details your rider needs to find you.</p></section>
        <form className={styles.deliveryForm} onSubmit={(event) => {
          event.preventDefault();
          cart.setDeliveryAddress(`${fullName}, ${phone}, ${barangay}, ${address}, near ${landmark}`);
          cart.setDeliveryInstructions(deliveryInstructions);
          setStatus("Delivery details saved for this app session.");
        }}>
          <FormField
            autoComplete="name"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="delivery-name"
            label="Full name"
            labelClassName={styles.fieldLabel}
            placeholder="Name of the person receiving"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
          <FormField
            autoComplete="tel"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="delivery-phone"
            inputMode="tel"
            label="Mobile number"
            labelClassName={styles.fieldLabel}
            placeholder="09XX XXX XXXX"
            required
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="delivery-barangay">Barangay</label>
            <select className={styles.field} id="delivery-barangay" required value={barangay} onChange={(event) => setBarangay(event.target.value)}>
              <option value="">Choose your barangay</option>
              <option>Poblacion</option><option>San Angel</option><option>Magcal</option><option>Funda-Dalipe</option>
            </select>
          </div>
          <FormField
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="delivery-address"
            label="Street and house number"
            labelClassName={styles.fieldLabel}
            placeholder="House number, street, or sitio"
            required
            value={address || cart.deliveryAddress}
            onChange={(event) => {
              setAddress(event.target.value);
              cart.setDeliveryAddress(event.target.value);
            }}
          />
          <FormField
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="delivery-landmark"
            label="Landmark"
            labelClassName={styles.fieldLabel}
            placeholder="A nearby store, school, or landmark"
            required
            value={landmark}
            onChange={(event) => setLandmark(event.target.value)}
          />
          <section className={styles.mapCard} aria-label="Optional map pin">
            <div><strong>Pin your exact spot</strong><p>Help your rider find your door faster.</p></div>
            <button type="button" onClick={() => setStatus("Map pin preview selected.")}>Add pin</button>
          </section>
          <FormField
            as="textarea"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="delivery-notes"
            label={<>Note for the rider <span>(optional)</span></>}
            labelClassName={styles.fieldLabel}
            placeholder="Gate color, floor, or other helpful details"
            rows={3}
            value={deliveryInstructions || cart.deliveryInstructions}
            onChange={(event) => {
              setDeliveryInstructions(event.target.value);
              cart.setDeliveryInstructions(event.target.value);
            }}
          />
          <button className={styles.primaryButton} type="submit">Continue to review</button>
        </form>
        {status ? <p className={styles.notice} role="status">{status} <Link href="/checkout/review">Review order</Link></p> : null}
      </PreviewPageFrame>
    );
  }

  if (kind === "order-status") {
    return (
      <PreviewPageFrame title="Order status" backTo="/home">
        <section className={styles.orderHeading}>
          <p className={styles.eyebrow}>Kanto Eats · placed 12:35 PM</p>
          <h2>Order #{entityId === "preview" ? "ON-48276" : entityId}</h2>
          <p className={styles.statusPill}>Preparing your order</p>
          <p className={styles.orderEta}>Estimated arrival <strong>1:05–1:20 PM</strong></p>
        </section>
        <ol className={styles.orderTimeline} aria-label="Order progress">
          <li className={styles.timelineDone}><span />New <small>Order placed with the shop</small></li>
          <li className={styles.timelineDone}><span />Accepted <small>The shop accepted your order</small></li>
          <li className={styles.timelineCurrent}><span />Preparing <small>Your food is being prepared</small></li>
          <li><span />Ready <small>Waiting for pickup</small></li>
          <li><span />With rider <small>Your rider is on the way</small></li>
          <li><span />Delivered</li>
        </ol>
        <section className={styles.cashToPrepare}>
          <span>Cash to prepare</span><strong>₱630</strong><small>Total · Your change from ₱1,000 is ₱370</small>
        </section>
        <section className={styles.orderContacts} aria-label="Order contacts">
          <div><span className={styles.contactMark} aria-hidden="true">K</span><span><strong>Kanto Eats</strong><small>Shop</small></span><a href="tel:+63281234567" aria-label="Call Kanto Eats">Call</a></div>
          <div><span className={styles.contactMark} aria-hidden="true">R</span><span><strong>Rider</strong><small>Shows once assigned</small></span><button type="button" disabled aria-label="Rider call button becomes available after assignment">Call</button></div>
        </section>
        <button className={styles.cancelOrderButton} type="button" onClick={() => setStatus("Order cancellation is not connected in this preview.")}>Cancel order <span>Free until preparation starts</span></button>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
        <div className={styles.actions}><Link className={styles.secondaryLink} href={`/orders/${entityId}/states`}>See other order updates</Link><Link className={styles.secondaryLink} href={`/orders/${entityId}/delivered`}>Delivered screen</Link><Link className={styles.secondaryLink} href={`/orders/${entityId}/report`}>Report an order problem</Link></div>
      </PreviewPageFrame>
    );
  }

  if (kind === "delivered") {
    return (
      <PreviewPageFrame title="Delivered" backTo={`/orders/${entityId}`} showNavigation activeItem="orders">
        <section className={styles.deliveredIntro}>
          <Image className={styles.deliveredImage} src="/assets/graphics-illustrations/mobile/delivered/delivered-illustration-transparent.png" alt="" width={520} height={347} sizes="220px" />
          <p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p>
          <h2>Delivered</h2>
          <p>Today · 1:18 PM</p>
        </section>
        <section className={styles.receiptCard} aria-labelledby="receipt-title">
          <h3 id="receipt-title">Order summary</h3>
          <ReceiptRow label="Chicken Adobo × 2" value="₱370" />
          <ReceiptRow label="Lechon Kawali" value="₱220" />
          <ReceiptRow label="Delivery fee" value="₱35" />
          <ReceiptRow label="Service fee" value="₱5" />
          <ReceiptRow label="Paid" value="₱630" strong />
          <ReceiptRow label="Change" value="₱370" />
        </section>
        <div className={styles.deliveredActions}>
          <Link className={styles.primaryButton} href="/">Order again</Link>
          <Link className={styles.secondaryButton} href={`/orders/${entityId}/report`}>Report a problem</Link>
        </div>
        <Link className={styles.secondaryLink} href={`/orders/${entityId}/report/unauthorized`}>I didn’t place this order</Link>
        <p className={styles.receiptNote}>A receipt record is available in your order details.</p>
      </PreviewPageFrame>
    );
  }

  if (kind === "rider-arrived") {
    return (
      <PreviewPageFrame title="Rider arrival" backTo={`/orders/${entityId}`} showNavigation activeItem="orders">
        <section className={styles.riderArrivalHeading}><p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p><h2>Your rider is here</h2><p>Please meet your rider at the delivery address.</p></section>
        <article className={styles.riderContactCard}>
          <Image src="/assets/graphics-illustrations/mobile/order-status/rider-profile.png" alt="" width={152} height={152} sizes="3.5rem" />
          <div><h3>Juan Dela Cruz</h3><p>Rider · Arrived</p></div>
          <button type="button" onClick={() => setStatus("Calling the rider is not connected in this preview.")}>Call</button>
        </article>
        <section className={styles.paymentHero} aria-label="Amount to pay in cash">
          <span>Amount to pay in cash</span><strong>₱630</strong>
        </section>
        <section className={styles.paymentBreakdown} aria-labelledby="bill-title">
          <h3 id="bill-title">Your bill</h3>
          <ReceiptRow label="Your bill" value="₱1,000" />
          <ReceiptRow label="Senior or PWD discount" value="−₱0" />
          <ReceiptRow label="Your change" value="₱370" strong />
        </section>
        <p className={styles.receiptNote}>Pay the rider and take your change. The rider marks your order Delivered.</p>
        {status ? <p role="status" className={styles.notice}>{status}</p> : null}
      </PreviewPageFrame>
    );
  }

  if (kind === "order-states") {
    return (
      <PreviewPageFrame title="Order updates" backTo={`/orders/${entityId}`}>
        <section className={styles.intro}><p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p><h2>Order updates</h2><p>What you may see while your order is being prepared and delivered.</p></section>
        <section className={styles.updateGroup} aria-labelledby="waiting-shop-title">
          <p className={styles.updateLabel}>Waiting for the shop</p>
          <article className={styles.statusCard}><span className={styles.statusIcon}><Image src="/assets/icons/status/clock.svg" alt="" width={20} height={20} /></span><div><strong id="waiting-shop-title">The shop is checking your order</strong><p>Time left for the shop to accept: <b>08:42</b></p></div></article>
        </section>
        <section className={styles.updateGroup} aria-labelledby="rider-search-title">
          <p className={styles.updateLabel}>No rider yet</p>
          <article className={styles.statusCard}><span className={styles.statusIcon}><Image src="/assets/icons/utility/finding-driver.svg" alt="" width={20} height={20} /></span><div><strong id="rider-search-title">Finding a rider</strong><p>An admin is helping find a rider for your delivery.</p></div></article>
        </section>
        <section className={styles.updateGroup} aria-labelledby="cancel-state-title">
          <p className={styles.updateLabel}>Free to cancel</p>
          <article className={styles.statusCard}><span className={styles.statusIcon}><Image src="/assets/icons/utility/free-to-cancel.svg" alt="" width={20} height={20} /></span><div><strong id="cancel-state-title">You can cancel this order</strong><p>The cancel button becomes available after the wait.</p></div></article>
        </section>
        <section className={styles.updateGroup} aria-labelledby="rejected-state-title">
          <p className={styles.updateLabel}>If the shop rejects</p>
          <article className={styles.statusCard}><span className={styles.statusIcon}><Image src="/assets/icons/utility/x-circle.svg" alt="" width={20} height={20} /></span><div><strong id="rejected-state-title">Order rejected</strong><p>The shop’s reason appears here.</p></div></article>
          <Link className={styles.primaryButton} href="/home">Find another shop</Link>
        </section>
        <Link className={styles.secondaryLink} href={`/orders/${entityId}`}>View order timeline</Link>
      </PreviewPageFrame>
    );
  }

  if (kind === "unusual-activity") {
    return (
      <PreviewPageFrame title="Order check" backTo={`/orders/${entityId}`}>
        <section className={styles.intro}><p className={styles.eyebrow}>Shown only for unusual orders</p><h2>Confirm your order</h2><p>Please confirm this order before the timer ends.</p></section>
        <section className={styles.confirmTimer}><span>Time left to confirm</span><strong>04:59</strong></section>
        <section className={styles.reviewCard}>
          <div className={styles.sectionHeading}><h2>Order summary</h2></div>
          <p className={styles.reviewShopName}>Kanto Eats</p>
          <div className={styles.reviewLine}><span>Chicken Adobo × 2</span><strong>₱370</strong></div>
          <div className={styles.reviewLine}><span>Lechon Kawali</span><strong>₱220</strong></div>
          <div className={styles.reviewLine}><span>Total</span><strong>₱630</strong></div>
        </section>
        <div className={styles.confirmActions}>
          <button className={styles.primaryButton} type="button" onClick={() => setConfirmed(true)}>Yes, confirm my order</button>
          <button className={styles.secondaryButton} type="button" onClick={() => setStatus("Order cancellation is not connected in this preview.")}>Cancel order</button>
        </div>
        {confirmed ? <p className={styles.notice} role="status">Order confirmed. Live order placement is not connected in this preview.</p> : null}
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PreviewPageFrame>
    );
  }
 return null;
}

function ReceiptRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={strong ? styles.receiptRowStrong : styles.receiptRow}><span>{label}</span><strong>{value}</strong></div>;
}
