"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { ScreenHeader } from "../../components/ScreenHeader";
import { useCart } from "../cart/CartProvider";
import styles from "./prototype-screens.module.css";

export type PrototypeScreenKind =
  | "area-picker"
  | "home"
  | "business"
  | "delivery-details"
  | "order-status"
  | "delivered"
  | "rider-arrived"
  | "order-states"
  | "unusual-activity"
  | "inquiry"
  | "verify";

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: "⌂" },
  { id: "shop", label: "Shop", href: "/", icon: "⌕" },
  { id: "cart", label: "Cart", href: "/cart", icon: "▤" },
  { id: "orders", label: "Orders", href: "/orders/preview", icon: "◷" },
];

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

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

export function PrototypeScreen({
  kind,
  entityId = "preview",
}: {
  kind: PrototypeScreenKind;
  entityId?: string;
}) {
  const [selectedArea, setSelectedArea] = useState("Antique");
  const [address, setAddress] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const cart = useCart();

  function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) {
    event.preventDefault();
    setStatus(text);
  }

  if (kind === "area-picker") {
    return (
      <PageFrame title="Choose your area">
        <div className={styles.heroImage}>
          <Image src="/assets/graphics-illustrations/mobile/area-picker/antique-landscape.png" alt="Antique landscape" width={1383} height={598} sizes="(max-width: 480px) 100vw, 430px" priority />
          <div className={styles.heroLogo}><Image src="/assets/logo/opennow-logo.png" alt="OpenNow" width={460} height={136} sizes="145px" /></div>
        </div>
        <section className={styles.intro}>
          <p className={styles.eyebrow}>Delivery where you are</p>
          <h2>Choose your area</h2>
          <p>See nearby shops and services available around you.</p>
        </section>
        <label className={styles.fieldLabel} htmlFor="area-select">Delivery area</label>
        <select id="area-select" className={styles.field} value={selectedArea} onChange={(event) => setSelectedArea(event.target.value)}>
          <option>Antique</option><option>Quezon City</option><option>Makati</option><option>Cebu City</option>
        </select>
        <Link className={styles.primaryLink} href="/home">Continue with {selectedArea}</Link>
      </PageFrame>
    );
  }

  if (kind === "home") {
    return (
      <PageFrame title="OpenNow" showNavigation activeItem="home">
        <div className={styles.homeHero}>
          <div><p className={styles.eyebrow}>Delivering to your area</p><h2>Hungry?</h2><p>Open now, delivers to you.</p></div>
          <Image src="/assets/graphics-illustrations/mobile/home-page/food-delivery-box.png" alt="Food delivery box illustration" width={488} height={452} sizes="(max-width: 480px) 55vw, 244px" />
        </div>
        <label className={styles.fieldLabel} htmlFor="home-search">Find a shop or dish</label>
        <input id="home-search" className={styles.field} placeholder="Search nearby" />
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h2>Browse categories</h2><span>Explore</span></div>
          <div className={styles.categoryGrid}>
            {["Food", "Groceries", "Shops", "Services"].map((category) => <Link className={styles.categoryTile} href={category === "Services" ? "/businesses/poblacion-barbershop" : "/"} key={category}><span aria-hidden="true">{category === "Food" ? "♨" : category === "Groceries" ? "▣" : category === "Shops" ? "⌂" : "✂"}</span>{category}</Link>)}
          </div>
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHeading}><h2>Open now, delivers to you</h2><Link href="/">View all</Link></div>
          <RestaurantLink title="Kanto Eats" detail="Filipino · 20–30 min · ₱29 delivery" image="/assets/restaurant-logos/kanto-eats.png" />
          <RestaurantLink title="Poblacion Barbershop" detail="Services · Bookings available" image="/assets/graphics-illustrations/mobile/business-page/barbershop.jpg" imageWidth={736} imageHeight={1096} href="/businesses/poblacion-barbershop" />
        </section>
      </PageFrame>
    );
  }

  if (kind === "business") {
    return (
      <PageFrame title="Poblacion Barbershop" backTo="/home">
        <div className={styles.businessCover}><Image src="/assets/graphics-illustrations/mobile/business-page/barbershop.jpg" alt="Barbershop interior" width={736} height={1096} sizes="(max-width: 480px) 100vw, 430px" /></div>
        <section className={styles.intro}><p className={styles.eyebrow}>Open today · Quezon City</p><h2>Poblacion Barbershop</h2><p>Good cuts, easy bookings, and friendly local service.</p></section>
        <section className={styles.section}><div className={styles.sectionHeading}><h2>Services</h2><span>Choose a service</span></div>
          {[["Haircut", "₱350", "/assets/graphics-illustrations/mobile/business-page/haircut.jpg"], ["Beard trim", "₱180", "/assets/graphics-illustrations/mobile/business-page/beard-trim.jpg"], ["Hair wash", "₱120", "/assets/graphics-illustrations/mobile/business-page/hairwash.jpg"]].map(([name, price, image]) => <article className={styles.serviceCard} key={name}><Image src={image} alt="" width={160} height={200} sizes="78px" /><div><h3>{name}</h3><p>About 30 minutes</p><strong>{price}</strong></div><button type="button" onClick={() => setStatus(`${name} booking is not connected in this preview.`)}>Select</button></article>)}
        </section>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PageFrame>
    );
  }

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

  if (kind === "inquiry") {
    return (
      <PageFrame title="Support inquiry" backTo="/home">
        <section className={styles.intro}><p className={styles.eyebrow}>Poblacion Barbershop</p><h2>How can we help?</h2><p>Write a message for the support team.</p></section>
        <div className={styles.chatBubble}><strong>Poblacion Barbershop</strong><p>Hi! Send us a message and we’ll get back to you.</p></div>
        <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Sending messages is not connected in this preview.")}><label className={styles.fieldLabel} htmlFor="support-message">Your message</label><textarea className={styles.field} id="support-message" rows={4} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a message" required /><button className={styles.primaryButton} type="submit">Send message</button></form>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PageFrame>
    );
  }

  return (
    <PageFrame title="Verify your number" backTo="/support/inquiry">
      <section className={styles.intro}><p className={styles.eyebrow}>Account verification</p><h2>Verify your number</h2><p>Enter the code sent to your phone to continue.</p></section>
      <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Number verification is not connected in this preview.")}><label className={styles.fieldLabel} htmlFor="verification-code">Verification code</label><input className={styles.field} id="verification-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))} placeholder="6-digit code" required /><button className={styles.primaryButton} type="submit">Continue</button></form>
      <button className={styles.textButton} type="button" onClick={() => setStatus("A new code cannot be sent in this preview.")}>Resend code</button>
      {status ? <p className={styles.notice} role="status">{status}</p> : null}
    </PageFrame>
  );
}

function RestaurantLink({ title, detail, image, imageWidth = 200, imageHeight = 196, href = "/" }: { title: string; detail: string; image: string; imageWidth?: number; imageHeight?: number; href?: string }) {
  return <Link className={styles.restaurantCard} href={href}><Image src={image} alt="" width={imageWidth} height={imageHeight} sizes="68px" /><span><strong>{title}</strong><small>{detail}</small></span><span aria-hidden="true">›</span></Link>;
}

export function CheckoutReviewPage() {
  const cart = useCart();
  return (
    <PageFrame title="Review order" backTo="/cart">
      <section className={styles.intro}><p className={styles.eyebrow}>Kanto Eats</p><h2>Review order</h2><p>Check your items and delivery details before placing an order.</p></section>
      <section className={styles.reviewCard}><div className={styles.sectionHeading}><h2>Shop and items</h2><Link href="/cart">Edit</Link></div>{cart.lines.length ? cart.lines.map((line) => <div className={styles.reviewLine} key={line.lineId}><span>{line.quantity} × {line.item.name}</span><strong>{peso.format(line.totalPrice)}</strong></div>) : <p>Your cart is empty. <Link href="/">Browse the menu</Link></p>}<div className={styles.reviewLine}><strong>Subtotal</strong><strong>{peso.format(cart.subtotal)}</strong></div></section>
      <section className={styles.reviewCard}><div className={styles.sectionHeading}><h2>Delivery details</h2><Link href="/delivery-details">Edit</Link></div><p>{cart.deliveryAddress || "Add a delivery address to continue."}</p>{cart.deliveryInstructions ? <p>Instructions: {cart.deliveryInstructions}</p> : null}</section>
      <button className={styles.primaryButton} disabled={!cart.itemCount || !cart.deliveryAddress} type="button">Place order</button>
      <p className={styles.helpText}>Order placement is not connected in this preview.</p>
    </PageFrame>
  );
}
