import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { ScreenHeader } from "../../components/ScreenHeader";
import styles from "./prototype-screens.module.css";

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: "⌂" },
  { id: "shop", label: "Shop", href: "/", icon: "⌕" },
  { id: "cart", label: "Cart", href: "/cart", icon: "▤" },
  { id: "orders", label: "Orders", href: "/orders/preview", icon: "◷" },
];

type PreviewPageFrameProps = {
  title: string;
  backTo?: string;
  children: React.ReactNode;
  showNavigation?: boolean;
  activeItem?: string;
};

export function PreviewPageFrame({
  title,
  backTo,
  children,
  showNavigation = false,
  activeItem = "home",
}: PreviewPageFrameProps) {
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
