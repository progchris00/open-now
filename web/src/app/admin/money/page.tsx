"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { CashPaymentsScreen } from "@/features/admin/CashPaymentsScreen";

export default function Page() {
  return <AdminGate>{() => <CashPaymentsScreen />}</AdminGate>;
}
