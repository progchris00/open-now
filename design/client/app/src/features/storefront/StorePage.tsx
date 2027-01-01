"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { type CartAddition, type MenuItem, MenuItemCard } from "../../components/MenuItemCard";
import { ScreenHeader } from "../../components/ScreenHeader";
import { ItemSheetDialog } from "./ItemSheetDialog";
import { useCart } from "../cart/CartProvider";
import styles from "./storefront.module.css";

const menu: MenuItem[] = [
  {
    id: "adobo",
    name: "Chicken Adobo",
    description: "Slow-braised chicken, garlic rice, pickled vegetables",
    price: 185,
    initials: "CA",
    imageSrc: "/assets/catalog/menu-items/chicken-adobo.jpeg",
    imageWidth: 468,
    imageHeight: 654,
    options: [
      { id: "extra-rice", name: "Extra rice", price: 20 },
      { id: "add-egg", name: "Add egg", price: 15 },
    ],
  },
  {
    id: "lechon",
    name: "Lechon Kawali",
    description: "Crisp pork belly, atchara, garlic rice",
    price: 220,
    initials: "LK",
    imageSrc: "/assets/catalog/menu-items/lechon-kawali.jpeg",
    imageWidth: 480,
    imageHeight: 640,
    soldOut: true,
  },
  {
    id: "sisig",
    name: "Pork Sisig",
    description: "Sizzling chopped pork, calamansi, steamed rice",
    price: 210,
    initials: "PS",
    imageSrc: "/assets/catalog/menu-items/pork-sisig.jpeg",
    imageWidth: 481,
    imageHeight: 636,
  },
  {
    id: "pancit",
    name: "Pancit Canton",
    description: "Wok-tossed noodles, vegetables, citrus",
    price: 165,
    initials: "PC",
    imageSrc: "/assets/catalog/menu-items/pancit-canton.jpeg",
    imageWidth: 452,
    imageHeight: 678,
  },
];

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function StorePage() {
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const cart = useCart();
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");

  const cartLabel = cart.itemCount === 0
    ? "Your cart is empty"
    : `${cart.itemCount} ${cart.itemCount === 1 ? "item" : "items"} · ${peso.format(cart.subtotal)}`;

  function addToCart(addition: CartAddition) {
    const { item, quantity, note } = addition;
    cart.addLine(addition);
    setNotice(
      `${quantity} ${item.name} added to cart${note ? ". Note saved." : ""}`,
    );
    window.setTimeout(() => setNotice(""), 2400);
  }

  return (
    <main className={styles.storeShell}>
      <div className={styles.storeContent}>
        <ScreenHeader
          title="Shop"
          backTo="/"
          rightAction={
            <button
              className={`${styles.headerIconButton} ${saved ? styles.headerIconButtonSaved : ""}`}
              type="button"
              aria-label={saved ? "Remove Kanto Eats from saved stores" : "Save Kanto Eats"}
              aria-pressed={saved}
              onClick={() => setSaved((current) => !current)}
            >
              <Image src="/assets/icons/utility/heart.svg" alt="" width={22} height={22} />
            </button>
          }
        />

        <div className={styles.storeCover}>
          <Image
            src="/assets/graphics-illustrations/mobile/shop-page/restaurant-hero-background.png"
            alt=""
            width={1200}
            height={480}
            sizes="(max-width: 390px) 100vw, 24.375rem"
            priority
          />
          <span className={styles.storeCoverLabel}>Local favorite · San Jose</span>
        </div>

        <section className={styles.storeIntro} aria-labelledby="store-name">
          <div className={styles.storeInfo}>
            <div className={styles.storeNameLine}><h2 id="store-name">Kanto Eats</h2><span className={styles.openPill}>Open</span></div>
            <p className={styles.storeMeta}>Today 9:00 AM–9:00 PM <span>·</span> ₱29 delivery</p>
            <p className={styles.storeMeta}>Filipino · Rice meals · ★ 4.8 · 20–30 min</p>
          </div>
        </section>

        <nav className={styles.menuCategories} aria-label="Menu categories">
          {["All", "Rice meals", "Noodles", "Drinks", "Snacks"].map((category, index) => (
            <a className={index === 0 ? styles.menuCategoryActive : styles.menuCategory} href={`#${index === 0 ? "all-items" : "all-items"}`} key={category}>{category}</a>
          ))}
        </nav>

        <section className={styles.menuSection} aria-labelledby="popular-title" id="all-items">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="popular-title">Menu</h2>
            </div>
            <span className={styles.sectionCount}>{menu.length - 1} available</span>
          </div>
          <div>
            {menu.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                onSelect={setSelectedItem}
                onAdd={(selected) =>
                  addToCart({
                    item: selected,
                    quantity: 1,
                    note: "",
                    options: [],
                    unitPrice: selected.price,
                    totalPrice: selected.price,
                  })
                }
              />
            ))}
          </div>
        </section>

      </div>

      <div className={styles.bottomDock}>
        <Link
          className={`${styles.cartSummary} ${cart.itemCount === 0 ? styles.cartSummaryEmpty : ""}`}
          href="/cart"
          aria-label="Cart summary"
        >
          <span>{cartLabel}</span>
          <span>{cart.itemCount > 0 ? "View your order" : "Add a dish to get started"}</span>
        </Link>
      </div>

      <ItemSheetDialog
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onAddToCart={addToCart}
      />
      <p className={styles.screenReaderNotice} aria-live="polite">{notice}</p>
    </main>
  );
}
