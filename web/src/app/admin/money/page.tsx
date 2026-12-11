"use client";

import { CashDesk } from "@/admin/money/CashDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-7 Cash & payments. */
export default function Page() {
  return <AdminGate>{() => <CashDesk />}</AdminGate>;
}
