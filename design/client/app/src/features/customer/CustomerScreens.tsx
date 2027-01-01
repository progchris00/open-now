"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";

export type CustomerScreenKind = "area-picker" | "home" | "business";

const areas = ["San Jose", "Sibalom", "Tibiao", "Hamtic", "Barbaza"];
const categories = ["Food", "Grocery", "Shops", "Services", "More"];

const shops = [
  {
    name: "Kanto Eats",
    category: "Filipino · Rice meals",
    hours: "Open until 9:00 PM",
    fee: "₱29 delivery",
    image: "/assets/restaurant-logos/kanto-eats.png",
    categoryType: "Food",
    open: true,
    href: "/",
  },
  {
    name: "Brew & Bites",
    category: "Cafe · Drinks and snacks",
    hours: "Open until 8:00 PM",
    fee: "₱25 delivery",
    image: "/assets/restaurant-logos/brew-and-bites.png",
    categoryType: "Food",
    open: true,
    href: "/",
  },
  {
    name: "Casa Grill",
    category: "Filipino · Grilled favorites",
    hours: "Open until 10:00 PM",
    fee: "₱35 delivery",
    image: "/assets/restaurant-logos/casa-grill.png",
    categoryType: "Food",
    open: true,
    href: "/",
  },
  {
    name: "Mila’s Kitchen",
    category: "Filipino · Home cooked",
    hours: "Closed today",
    fee: "Ordering is off",
    image: "/assets/restaurant-logos/kanto-eats.png",
    categoryType: "Food",
    open: false,
    href: "/",
  },
  {
    name: "Poblacion Barbershop",
    category: "Services · Hair and grooming",
    hours: "Open until 9:00 PM",
    fee: "Inquiry only",
    image: "/assets/graphics-illustrations/mobile/business-page/barbershop.jpg",
    categoryType: "Services",
    open: true,
    href: "/businesses/poblacion-barbershop",
  },
];

export function CustomerScreen({ kind }: { kind: CustomerScreenKind }) {
  const [selectedArea, setSelectedArea] = useState("San Jose");
  const [areaQuery, setAreaQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Food");
  const [shopQuery, setShopQuery] = useState("");

  if (kind === "area-picker") {
    const filteredAreas = areas.filter((area) =>
      area.toLowerCase().includes(areaQuery.trim().toLowerCase()),
    );

    return (
      <PreviewPageFrame title="Choose your area" showHeader={false}>
        <section className={styles.areaIntro}>
          <div className={styles.areaBrand}>
            <Image src="/assets/logo/opennow-logo-white-transparent.png" alt="OpenNow" width={290} height={86} />
          </div>
          <h1>Where should we deliver?</h1>
          <p>Choose a town to see nearby shops and services.</p>
        </section>

        <label className={styles.fieldLabel} htmlFor="area-search">Search town or barangay</label>
        <input
          className={styles.field}
          id="area-search"
          onChange={(event) => setAreaQuery(event.target.value)}
          placeholder="Search town or barangay"
          type="search"
          value={areaQuery}
        />

        <section className={styles.areaList} aria-labelledby="pilot-areas-title">
          <div className={styles.sectionHeading}>
            <h2 id="pilot-areas-title">Pilot areas</h2>
            <span>Antique</span>
          </div>
          {filteredAreas.map((area) => {
            const active = selectedArea === area;
            return (
              <button
                aria-pressed={active}
                className={`${styles.areaOption} ${active ? styles.areaOptionActive : ""}`}
                key={area}
                onClick={() => setSelectedArea(area)}
                type="button"
              >
                <span className={styles.areaPin} aria-hidden="true"><Image src="/assets/icons/utility/location.svg" alt="" width={24} height={24} /></span>
                <span className={styles.areaCopy}><strong>{area}</strong><small>Antique</small></span>
                <span className={styles.areaChevron} aria-hidden="true">{active ? "✓" : "›"}</span>
              </button>
            );
          })}
          {filteredAreas.length === 0 ? <p className={styles.emptySearch}>No pilot areas match that search.</p> : null}
        </section>

        <Link className={styles.areaContinue} href="/home">Continue <span>· {selectedArea}</span><b aria-hidden="true">→</b></Link>
      </PreviewPageFrame>
    );
  }

  if (kind === "home") {
    const visibleShops = shops.filter((shop) =>
      (selectedCategory === "More" || shop.categoryType === selectedCategory) &&
      `${shop.name} ${shop.category}`.toLowerCase().includes(shopQuery.trim().toLowerCase()),
    );
    const openShops = visibleShops.filter((shop) => shop.open);
    const closedShops = visibleShops.filter((shop) => !shop.open);

    return (
      <PreviewPageFrame title="Home" showHeader={false} showNavigation activeItem="home">
        <h1 className={styles.srOnly}>Browse nearby shops and services</h1>
        <div className={styles.homeLocationRow}>
          <Link className={styles.homeLocation} href="/area-picker">
            <span aria-hidden="true"><Image src="/assets/icons/utility/location.svg" alt="" width={22} height={22} /></span>
            <span><small>Delivering to</small><strong>Barangay Poblacion, {selectedArea}</strong></span>
            <b aria-hidden="true"><Image src="/assets/icons/utility/chevron-down.svg" alt="" width={16} height={16} /></b>
          </Link>
          <button className={styles.homeProfile} type="button" aria-label="Account"><Image src="/assets/icons/utility/profile.svg" alt="" width={24} height={24} /></button>
        </div>

        <label className={styles.homeSearch} htmlFor="home-search">
          <Image src="/assets/icons/utility/search.svg" alt="" width={22} height={22} />
          <input
            id="home-search"
            aria-label="Search shops, products or services"
            onChange={(event) => setShopQuery(event.target.value)}
            placeholder="Search shops, products or services"
            type="search"
            value={shopQuery}
          />
        </label>

        <nav className={styles.categoryChips} aria-label="Shop categories">
          {categories.map((category) => (
            <button
              aria-pressed={selectedCategory === category}
              className={selectedCategory === category ? styles.categoryChipActive : styles.categoryChip}
              key={category}
              onClick={() => setSelectedCategory(category)}
              type="button"
            >
              {category}
            </button>
          ))}
        </nav>

        <section className={styles.homeShopSection} aria-labelledby="open-shops-title">
          <div className={styles.homeSectionHeading}><h2 id="open-shops-title">Open now, delivers to you</h2><span>{openShops.length} shops</span></div>
          {openShops.map((shop) => <ShopRow key={shop.name} shop={shop} />)}
          {openShops.length === 0 ? <p className={styles.emptySearch}>No open shops match that search.</p> : null}
        </section>

        <section className={styles.homeShopSection} aria-labelledby="closed-shops-title">
          <div className={styles.homeSectionHeading}><h2 id="closed-shops-title">Closed today</h2><span>Ordering off</span></div>
          {closedShops.map((shop) => <ShopRow key={shop.name} shop={shop} />)}
          {closedShops.length === 0 ? <p className={styles.closedHint}>No closed shops match that search.</p> : null}
        </section>
      </PreviewPageFrame>
    );
  }

  return (
    <PreviewPageFrame title="Poblacion Barbershop" backTo="/home">
      <div className={styles.businessCover}><Image src="/assets/graphics-illustrations/mobile/business-page/barbershop.jpg" alt="Barbershop interior" width={736} height={1096} sizes="(max-width: 480px) 100vw, 24rem" /></div>
      <section className={styles.intro}><p className={styles.eyebrow}>Barbershop · Open today</p><h2>Poblacion Barbershop</h2><p>9:00 AM–9:00 PM · Poblacion, San Jose</p></section>
      <section className={styles.section}><div className={styles.sectionHeading}><h2>Services</h2></div>
        {[
          ['Classic Haircut', '₱150–₱250', '30 min', '/assets/graphics-illustrations/mobile/business-page/haircut.jpg'],
          ['Haircut & Beard Trim', '₱250–₱350', '45 min', '/assets/graphics-illustrations/mobile/business-page/beard-trim.jpg'],
          ['Hair Wash & Massage', '₱180–₱280', '30 min', '/assets/graphics-illustrations/mobile/business-page/hairwash.jpg'],
        ].map(([name, price, duration, image]) => <article className={styles.serviceCard} key={name}><Image src={image} alt="" width={160} height={200} sizes="4.5rem" /><div><h3>{name}</h3><p>{duration}</p><strong>{price}</strong></div></article>)}
      </section>
      <p className={styles.inquiryNotice}>Inquiry only. No booking or payment.</p>
      <Link className={styles.primaryButton} href="/support/inquiry">Send an inquiry</Link>
    </PreviewPageFrame>
  );
}

function ShopRow({ shop }: { shop: (typeof shops)[number] }) {
  const content = (
    <>
      {shop.open ? <Image className={styles.shopThumb} src={shop.image} alt="" width={96} height={96} sizes="3.25rem" /> : <span className={styles.shopThumbPlaceholder} aria-hidden="true">MK</span>}
      <span className={styles.shopRowCopy}>
        <strong>{shop.name}</strong>
        <small>{shop.category}</small>
        <small>{shop.hours} · {shop.fee}</small>
      </span>
      <span className={shop.open ? styles.shopOpenBadge : styles.shopClosedBadge}>{shop.open ? "Open" : "Closed"}</span>
    </>
  );

  return shop.open ? (
    <Link className={styles.shopRow} href={shop.href}>{content}</Link>
  ) : (
    <div className={`${styles.shopRow} ${styles.shopRowClosed}`} aria-label={`${shop.name}, closed today, ordering off`}>{content}</div>
  );
}
