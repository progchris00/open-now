"use client";

import { ShopsTodayDesk } from "@/admin/areas/ShopsTodayDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-6 Today's shops. */
export default function Page() {
  return <AdminGate>{() => <ShopsTodayDesk />}</AdminGate>;
}
