import styles from "./shared-components.module.css";

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  initials: string;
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
        aria-label={`View ${item.name} details`}
      >
        <span className={styles.menuItemMark} aria-hidden="true">
          {item.initials}
        </span>
        <span className={styles.menuItemCopy}>
          <strong>{item.name}</strong>
          <span>{item.description}</span>
          <b>{peso.format(item.price)}</b>
        </span>
      </button>
      <button
        className={styles.addMenuItem}
        type="button"
        aria-label={`Add ${item.name} to cart`}
        onClick={() => onAdd?.(item)}
      >
        +
      </button>
    </article>
  );
}
