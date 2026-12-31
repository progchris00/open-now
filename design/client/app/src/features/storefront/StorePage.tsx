"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { type CartAddition, type MenuItem, MenuItemCard } from "../../components/MenuItemCard";
import { type Restaurant, RestaurantCard } from "../../components/RestaurantCard";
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

const nearby: Restaurant[] = [
  {
    name: "Tita Mila's Kitchen",
    cuisine: "Filipino · Comfort food",
    rating: "4.8",
    eta: "20–30 min",
    deliveryFee: "₱29 delivery",
    status: "Open now",
    href: "/",
    initials: "TM",
  },
];

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: "⌂" },
  { id: "explore", label: "Explore", href: "/", icon: "⌕" },
  { id: "orders", label: "Orders", icon: "▤" },
  { id: "account", label: "Account", icon: "○" },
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
    const { item, quantity, note, totalPrice } = addition;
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
          title="Kanto Eats"
          backTo="/"
          rightAction={
            <button
              className={styles.headerIconButton}
              type="button"
              aria-label={saved ? "Remove Kanto Eats from saved stores" : "Save Kanto Eats"}
              aria-pressed={saved}
              onClick={() => setSaved((current) => !current)}
            >
              {saved ? "♥" : "♡"}
            </button>
          }
        />

        <section className={styles.storeIntro} aria-labelledby="store-name">
          <div className={styles.storeArtwork}>
            <Image
              src="/assets/restaurant-logos/kanto-eats.png"
              alt=""
              width={200}
              height={196}
              sizes="80px"
              priority
            />
          </div>
          <div className={styles.storeInfo}>
            <p className={styles.kicker}>Filipino · Rice meals</p>
            <h1 id="store-name">Kanto Eats</h1>
            <p className={styles.storeMeta}>★ 4.8 <span>·</span> 20–30 min <span>·</span> ₱29 delivery</p>
            <span className={styles.openPill}>Open now</span>
          </div>
        </section>

        <div className={styles.deliveryNotice}>
          <span aria-hidden="true">⌖</span>
          Delivering to <strong>Home · Quezon City</strong>
        </div>

        <section className={styles.menuSection} aria-labelledby="popular-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>Made fresh today</p>
              <h2 id="popular-title">Popular</h2>
            </div>
            <span className={styles.sectionCount}>{menu.length} dishes</span>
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

        <section className={styles.nearbySection} aria-labelledby="nearby-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>A few more places</p>
              <h2 id="nearby-title">Nearby favorites</h2>
            </div>
          </div>
          {nearby.map((restaurant) => (
            <RestaurantCard key={restaurant.name} restaurant={restaurant} />
          ))}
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
        <BottomNavigation items={navigation} activeItem="explore" />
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
