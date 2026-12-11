"use client";

/** /admin/shops/[id] behind the admin gate (a client component, as OrdersPage). */
import { ShopPage } from "@/admin/shops/ShopPage";

import { AdminGate } from "./AdminGate";

export function ShopPageGate({ id }: { id: number }) {
  return <AdminGate>{() => <ShopPage id={id} />}</AdminGate>;
}
