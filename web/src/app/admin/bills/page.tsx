"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { BillsScreen } from "@/features/admin/BillsScreen";

export default function Page() {
  return <AdminGate>{() => <BillsScreen />}</AdminGate>;
}
