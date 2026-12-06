"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { ShopsTodayScreen } from "@/features/admin/ShopsTodayScreen";

export default function Page() {
  return <AdminGate>{() => <ShopsTodayScreen />}</AdminGate>;
}
