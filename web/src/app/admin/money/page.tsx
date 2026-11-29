"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { MoneyScreen } from "@/features/admin/MoneyScreen";

export default function Page() {
  return <AdminGate>{() => <MoneyScreen />}</AdminGate>;
}
