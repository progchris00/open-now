"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { ScreenHeader } from "../../components/ScreenHeader";
import styles from "../migration/prototype-screens.module.css";

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: "⌂" },
  { id: "shop", label: "Shop", href: "/", icon: "⌕" },
  { id: "cart", label: "Cart", href: "/cart", icon: "▤" },
  { id: "orders", label: "Orders", href: "/orders/preview", icon: "◷" },
];

function PageFrame({
  title,
  backTo,
  children,
  showNavigation = false,
  activeItem = "home",
}: {
  title: string;
  backTo?: string;
  children: React.ReactNode;
  showNavigation?: boolean;
  activeItem?: string;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <ScreenHeader title={title} backTo={backTo} />
        {children}
      </div>
      {showNavigation ? <BottomNavigation items={navigation} activeItem={activeItem} /> : null}
    </main>
  );
}

import { useCart } from "../cart/CartProvider";
export type DeliveryScreenKind = "delivery-details" | "order-status" | "delivered" | "rider-arrived" | "order-states" | "unusual-activity";
export function DeliveryScreen({ kind, entityId }: { kind: DeliveryScreenKind; entityId: string }) {
 const [address, setAddress] = useState(""); const [deliveryInstructions, setDeliveryInstructions] = useState(""); const [status, setStatus] = useState(""); const [confirmed, setConfirmed] = useState(false); const cart = useCart();
 function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) { event.preventDefault(); setStatus(text); }
  if (kind === "delivery-details") {
    return (
      <PageFrame title="Delivery details" backTo="/cart">
        <section className={styles.intro}><p className={styles.eyebrow}>Almost there</p><h2>Where should we deliver?</h2><p>Add the address and instructions for this order.</p></section>
        <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Address saved for this app session. Review your order to continue.")}>
          <label className={styles.fieldLabel} htmlFor="delivery-address">Street address</label>
          <input className={styles.field} id="delivery-address" value={address || cart.deliveryAddress} onChange={(event) => { setAddress(event.target.value); cart.setDeliveryAddress(event.target.value); }} placeholder="House number and street" required />
          <label className={styles.fieldLabel} htmlFor="delivery-notes">Delivery instructions <span>(optional)</span></label>
          <textarea className={styles.field} id="delivery-notes" rows={4} value={deliveryInstructions || cart.deliveryInstructions} onChange={(event) => { setDeliveryInstructions(event.target.value); cart.setDeliveryInstructions(event.target.value); }} placeholder="Landmark, gate, or other details" />
          <button className={styles.primaryButton} type="submit">Save delivery details</button>
        </form>
        {status ? <p className={styles.notice} role="status">{status} <Link href="/checkout/review">Review order</Link></p> : null}
      </PageFrame>
    );
  }

  if (kind === "order-status") {
    return (
      <PageFrame title="Order status" backTo="/home">
        <section className={styles.orderHeading}><p className={styles.eyebrow}>Kanto Eats</p><h2>Order #{entityId === "preview" ? "ON-48276" : entityId}</h2><p className={styles.statusPill}>Preparing your order</p></section>
        <ol className={styles.timeline}><li className={styles.timelineDone}><span />Order placed <small>We received your order</small></li><li className={styles.timelineCurrent}><span />Waiting for the shop <small>The shop is confirming your items</small></li><li><span />On the way <small>Your rider will pick up the order</small></li><li><span />Delivered</li></ol>
        <div className={styles.actions}><Link className={styles.secondaryLink} href={`/orders/${entityId}/states`}>See order updates</Link><Link className={styles.secondaryLink} href={`/orders/${entityId}/rider-arrived`}>Rider arrival preview</Link><Link className={styles.secondaryLink} href={`/orders/${entityId}/delivered`}>Delivered preview</Link><Link className={styles.secondaryLink} href={`/orders/${entityId}/report`}>Report an order problem</Link></div>
      </PageFrame>
    );
  }

  if (kind === "delivered") {
    return (
      <PageFrame title="Delivered" backTo={`/orders/${entityId}`}>
        <section className={styles.centeredState}><Image className={styles.deliveredImage} src="/assets/graphics-illustrations/mobile/delivered/delivered-illustration-transparent.png" alt="Delivery bag illustration" width={520} height={347} sizes="260px" /><p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p><h2>Your order was delivered</h2><p>We hope you enjoy your meal from Kanto Eats.</p><Link className={styles.primaryLink} href="/">Order again</Link></section>
      </PageFrame>
    );
  }

  if (kind === "rider-arrived") {
    return (
      <PageFrame title="Rider arrival" backTo={`/orders/${entityId}`}>
        <section className={styles.centeredState}><div className={styles.riderAvatar}><Image src="/assets/graphics-illustrations/mobile/order-status/rider-profile.png" alt="" width={152} height={152} sizes="76px" /></div><p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p><h2>Your rider is here</h2><h3>Juan Dela Cruz</h3><p>Please meet your rider at the delivery address.</p><button className={styles.secondaryButton} type="button" onClick={() => setStatus("Calling and messaging are not connected in this preview.")}>Contact rider</button>{status ? <p role="status" className={styles.notice}>{status}</p> : null}</section>
      </PageFrame>
    );
  }

  if (kind === "order-states") {
    return (
      <PageFrame title="Order updates" backTo={`/orders/${entityId}`}>
        <section className={styles.intro}><p className={styles.eyebrow}>Order #{entityId === "preview" ? "ON-48276" : entityId}</p><h2>Waiting for the shop</h2><p>The shop is checking your order. We’ll show the next update here.</p></section>
        <article className={styles.statusCard}><span className={styles.statusIcon}>◷</span><div><strong>Confirmation in progress</strong><p>This is a preview state. Live updates are not connected.</p></div></article>
        <Link className={styles.secondaryLink} href={`/orders/${entityId}`}>View order timeline</Link>
      </PageFrame>
    );
  }

  if (kind === "unusual-activity") {
    return (
      <PageFrame title="Order check" backTo={`/orders/${entityId}`}>
        <section className={styles.intro}><p className={styles.eyebrow}>Account security</p><h2>Confirm your order</h2><p>Please confirm this order before continuing.</p></section>
        <article className={styles.statusCard}><span className={styles.statusIcon}>!</span><div><strong>Kanto Eats</strong><p>Order #{entityId === "preview" ? "ON-48276" : entityId} · ₱560</p></div></article>
        <label className={styles.checkRow}><input checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} type="checkbox" />I placed this order</label>
        {confirmed ? <Link className={styles.primaryLink} href={`/orders/${entityId}`}>Continue</Link> : <p className={styles.helpText}>Confirm the order to continue.</p>}
        <Link className={styles.secondaryLink} href={`/orders/${entityId}/report/unauthorized`}>I didn’t place this order</Link>
      </PageFrame>
    );
  }
 return null;
}
