import Image from "next/image";
import Link from "next/link";
import styles from "./shared-components.module.css";

export type Restaurant = {
  name: string;
  cuisine: string;
  rating: string;
  eta: string;
  deliveryFee: string;
  status?: string;
  href: string;
  initials: string;
  imageSrc?: string;
};

type RestaurantCardProps = { restaurant: Restaurant };

export function RestaurantCard({ restaurant }: RestaurantCardProps) {
  return (
    <Link className={styles.restaurantCard} href={restaurant.href}>
      <span className={styles.restaurantMark} aria-hidden="true">
        {restaurant.imageSrc ? (
          <Image src={restaurant.imageSrc} alt="" width={96} height={96} sizes="60px" />
        ) : restaurant.initials}
      </span>
      <span className={styles.restaurantDetails}>
        <span className={styles.restaurantTopline}>
          <strong>{restaurant.name}</strong>
          {restaurant.status ? (
            <span className={styles.openStatus}>{restaurant.status}</span>
          ) : null}
        </span>
        <span className={styles.restaurantMeta}>{restaurant.cuisine}</span>
        <span className={styles.restaurantMeta}>
          <span aria-label={`${restaurant.rating} out of 5 stars`}>★ {restaurant.rating}</span>
          <span aria-hidden="true">·</span>
          <span>{restaurant.eta}</span>
          <span aria-hidden="true">·</span>
          <span>{restaurant.deliveryFee}</span>
        </span>
      </span>
      <span className={styles.cardChevron} aria-hidden="true">›</span>
    </Link>
  );
}
