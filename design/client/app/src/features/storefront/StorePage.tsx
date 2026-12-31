"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { type MenuItem, MenuItemCard } from "../../components/MenuItemCard";
import { type Restaurant, RestaurantCard } from "../../components/RestaurantCard";
import { ScreenHeader } from "../../components/ScreenHeader";
import { ItemSheetDialog } from "./ItemSheetDialog";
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
  { id: "home", label: "Home", href: "/", icon: "⌂" },
  { id: "search", label: "Explore", href: "/explore", icon: "⌕" },
  { id: "orders", label: "Orders", href: "/orders", icon: "▤" },
  { id: "account", label: "Account", href: "/account", icon: "○" },
];

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function StorePage() {
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cart, setCart] = useState<{
    count: number;
    total: number;
    notes: string[];
  }>({
    count: 0,
    total: 0,
    notes: [],
  });
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");

  const cartLabel = useMemo(() => {
    if (!cart.count) return "Your cart is empty";
    return `${cart.count} ${cart.count === 1 ? "item" : "items"} · ${peso.format(cart.total)}`;
  }, [cart]);

  function addToCart(item: MenuItem, quantity = 1, note = "") {
    setCart((current) => ({
      count: current.count + quantity,
      total: current.total + item.price * quantity,
      notes: note ? [...current.notes, `${item.name}: ${note}`] : current.notes,
    }));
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
              width={1335}
              height={1310}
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
                onAdd={(selected) => addToCart(selected)}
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
        <div
          className={`${styles.cartButton} ${cart.count === 0 ? styles.cartButtonEmpty : ""}`}
          aria-live="polite"
        >
          <span>{cartLabel}</span>
          <span>{cart.count > 0 ? "Added to your order" : "Add a dish to get started"}</span>
        </div>
        <BottomNavigation items={navigation} activeItem="home" />
      </div>

      <ItemSheetDialog
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onAddToCart={(item, quantity, note) => addToCart(item, quantity, note)}
      />
      <p className={styles.screenReaderNotice} aria-live="polite">{notice}</p>
    </main>
  );
}
