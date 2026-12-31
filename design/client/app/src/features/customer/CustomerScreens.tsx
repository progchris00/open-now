"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";

export type CustomerScreenKind = "area-picker" | "home" | "business";
export function CustomerScreen({ kind }: { kind: CustomerScreenKind }) {
 const [selectedArea, setSelectedArea] = useState("Antique"); const [status, setStatus] = useState("");
  if (kind === "area-picker") {
    return (
      <PreviewPageFrame title="Choose your area">
        <div className={styles.heroImage}>
          <Image src="/assets/graphics-illustrations/mobile/area-picker/antique-landscape.png" alt="Antique landscape" width={886} height={383} sizes="(max-width: 480px) calc(100vw - 2.3rem), 27.7rem" priority />
          <div className={styles.heroLogo}><Image src="/assets/logo/opennow-logo.png" alt="OpenNow" width={290} height={86} sizes="145px" /></div>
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
      </PreviewPageFrame>
    );
  }

  if (kind === "home") {
    return (
      <PreviewPageFrame title="OpenNow" showNavigation activeItem="home">
        <div className={styles.homeHero}>
          <div><p className={styles.eyebrow}>Delivering to your area</p><h2>Hungry?</h2><p>Open now, delivers to you.</p></div>
          <Image src="/assets/graphics-illustrations/mobile/home-page/food-delivery-box.png" alt="Food delivery box illustration" width={344} height={319} sizes="(max-width: 480px) 36vw, 10.8rem" />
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
      </PreviewPageFrame>
    );
  }

  if (kind === "business") {
    return (
      <PreviewPageFrame title="Poblacion Barbershop" backTo="/home">
        <div className={styles.businessCover}><Image src="/assets/graphics-illustrations/mobile/business-page/barbershop.jpg" alt="Barbershop interior" width={736} height={1096} sizes="(max-width: 480px) 100vw, 30rem" /></div>
        <section className={styles.intro}><p className={styles.eyebrow}>Open today · Quezon City</p><h2>Poblacion Barbershop</h2><p>Good cuts, easy bookings, and friendly local service.</p></section>
        <section className={styles.section}><div className={styles.sectionHeading}><h2>Services</h2><span>Choose a service</span></div>
          {[["Haircut", "₱350", "/assets/graphics-illustrations/mobile/business-page/haircut.jpg"], ["Beard trim", "₱180", "/assets/graphics-illustrations/mobile/business-page/beard-trim.jpg"], ["Hair wash", "₱120", "/assets/graphics-illustrations/mobile/business-page/hairwash.jpg"]].map(([name, price, image]) => <article className={styles.serviceCard} key={name}><Image src={image} alt="" width={160} height={200} sizes="4.5rem" /><div><h3>{name}</h3><p>About 30 minutes</p><strong>{price}</strong></div><button type="button" onClick={() => setStatus(`${name} booking is not connected in this preview.`)}>Select</button></article>)}
        </section>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PreviewPageFrame>
    );
  }
 return null;
}
function RestaurantLink({ title, detail, image, imageWidth = 200, imageHeight = 196, href = "/" }: { title: string; detail: string; image: string; imageWidth?: number; imageHeight?: number; href?: string }) {
  return <Link className={styles.restaurantCard} href={href}><Image src={image} alt="" width={imageWidth} height={imageHeight} sizes="68px" /><span><strong>{title}</strong><small>{detail}</small></span><span aria-hidden="true">›</span></Link>;
}
