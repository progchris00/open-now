import Image from "next/image";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { ScreenHeader } from "../../components/ScreenHeader";
import styles from "./prototype-screens.module.css";

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: <Image src="/assets/icons/navigation/home-default.svg" alt="" width={24} height={24} />, activeIcon: <Image src="/assets/icons/navigation/home-active.svg" alt="" width={24} height={24} /> },
  { id: "orders", label: "Orders", href: "/orders/preview", icon: <Image src="/assets/icons/navigation/orders-default.svg" alt="" width={24} height={24} />, activeIcon: <Image src="/assets/icons/navigation/orders-active.svg" alt="" width={24} height={24} /> },
  { id: "account", label: "Account", icon: <Image src="/assets/icons/navigation/account-default.svg" alt="" width={24} height={24} />, activeIcon: <Image src="/assets/icons/navigation/account-active.svg" alt="" width={24} height={24} /> },
];

type PreviewPageFrameProps = {
  title: string;
  backTo?: string;
  children: React.ReactNode;
  showNavigation?: boolean;
  showHeader?: boolean;
  activeItem?: string;
};

export function PreviewPageFrame({
  title,
  backTo,
  children,
  showNavigation = false,
  showHeader = true,
  activeItem = "home",
}: PreviewPageFrameProps) {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        {showHeader ? <ScreenHeader title={title} backTo={backTo} /> : null}
        {children}
      </div>
      {showNavigation ? <BottomNavigation items={navigation} activeItem={activeItem} /> : null}
    </main>
  );
}
