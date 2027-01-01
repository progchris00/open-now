import Image from "next/image";
import styles from "./shared-components.module.css";

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  initials: string;
  imageSrc?: string;
  imageWidth?: number;
  imageHeight?: number;
  options?: MenuItemOption[];
  soldOut?: boolean;
};

export type MenuItemOption = {
  id: string;
  name: string;
  price: number;
};

export type CartAddition = {
  item: MenuItem;
  quantity: number;
  note: string;
  options: MenuItemOption[];
  unitPrice: number;
  totalPrice: number;
};

type MenuItemCardProps = {
  item: MenuItem;
  onSelect?: (item: MenuItem) => void;
  onAdd?: (item: MenuItem) => void;
};

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function MenuItemCard({ item, onSelect, onAdd }: MenuItemCardProps) {
  return (
    <article className={styles.menuItemCard}>
      <button
        className={styles.menuItemSelect}
        type="button"
        onClick={() => onSelect?.(item)}
        disabled={item.soldOut}
        aria-label={`View ${item.name} details`}
      >
        <span className={styles.menuItemMark} aria-hidden="true">
          {item.imageSrc ? (
            <Image
              src={item.imageSrc}
              alt=""
              width={item.imageWidth ?? 500}
              height={item.imageHeight ?? 500}
              sizes="68px"
            />
          ) : item.initials}
        </span>
        <span className={styles.menuItemCopy}>
          <strong>{item.name}</strong>
          <span>{item.description}</span>
          <b>{item.soldOut ? "Sold out" : peso.format(item.price)}</b>
        </span>
      </button>
      <button
        className={styles.addMenuItem}
        type="button"
        aria-label={`Add ${item.name} to cart`}
        disabled={item.soldOut}
        onClick={() => onAdd?.(item)}
      >
        {item.soldOut ? "×" : "+"}
      </button>
    </article>
  );
}
