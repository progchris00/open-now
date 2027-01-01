import Link from "next/link";
import styles from "./shared-components.module.css";

export type NavigationItem = {
  id: string;
  label: string;
  href?: string;
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
};

type BottomNavigationProps = {
  items: NavigationItem[];
  activeItem: string;
  ariaLabel?: string;
};

export function BottomNavigation({
  items,
  activeItem,
  ariaLabel = "Main navigation",
}: BottomNavigationProps) {
  return (
    <nav className={styles.bottomNavigation} aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === activeItem;
        return (
          item.href ? (
            <Link
              className={active ? styles.navItemActive : styles.navItem}
              href={item.href}
              key={item.id}
              aria-current={active ? "page" : undefined}
            >
              <span className={styles.navIcon} aria-hidden="true">
                {active ? item.activeIcon ?? item.icon : item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          ) : (
            <span
              className={`${styles.navItem} ${styles.navUnavailable}`}
              key={item.id}
              aria-disabled="true"
            >
              <span className={styles.navIcon} aria-hidden="true">
                {active ? item.activeIcon ?? item.icon : item.icon}
              </span>
              <span>{item.label}</span>
            </span>
          )
        );
      })}
    </nav>
  );
}
