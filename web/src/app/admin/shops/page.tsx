"use client";

import { ShopsDesk } from "@/admin/shops/ShopsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI15-6 Shops. */
export default function Page() {
  return <AdminGate>{() => <ShopsDesk />}</AdminGate>;
}
