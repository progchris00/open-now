"use client";

/**
 * One account, two hats (X1, M8). Merchants and riders turn on Customer
 * mode with a switch in their settings; on customer pages they then see a
 * small "Customer mode · Back to …" bar. A merchant also sees a banner when
 * a new order arrives at the shop, so shopping never hides it. Customers,
 * admins and guests see nothing.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useMe } from "@/api/auth";
import { useShopOrders } from "@/api/merchant";
import { setCustomerMode } from "@/lib/customer-mode";
import { cn } from "@/lib/cn";

type Area = "customer" | "merchant" | "rider";

const BACK: Record<string, { href: string; label: string }> = {
  merchant: { href: "/merchant", label: "Back to my shop" },
  rider: { href: "/rider", label: "Back to rider mode" },
};

function NewOrderBanner() {
  const orders = useShopOrders();
  const waiting = orders.data?.filter((order) => order.status === "new").length ?? 0;
  if (waiting === 0) return null;
  return (
    <p role="alert" className="w-full rounded-control bg-warning-soft p-2 text-sm font-bold text-warning">
      New order at your shop.{" "}
      <Link href="/merchant/orders" className="underline">
        Open orders
      </Link>
    </p>
  );
}

export function ModeSwitch({ area, className }: { area: Area; className?: string }) {
  const me = useMe();
  const router = useRouter();
  const role = me.data?.role;
  const worksAtShop = role === "merchant" || Boolean(me.data?.shop_role);
  const key = worksAtShop ? "merchant" : role;
  if (area !== "customer" || !key || !(key in BACK)) return null;

  const back = BACK[key];
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className="text-sm text-muted">Customer mode</span>
      <button
        type="button"
        onClick={() => {
          setCustomerMode(false);
          router.push(back.href);
        }}
        className="shrink-0 rounded-control border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink hover:bg-canvas"
      >
        {back.label}
      </button>
      {worksAtShop && <NewOrderBanner />}
    </div>
  );
}
