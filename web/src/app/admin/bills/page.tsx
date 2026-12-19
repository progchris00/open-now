"use client";

import { BillsDesk } from "@/admin/money/BillsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-7 Monthly bills. */
export default function Page() {
  return <AdminGate>{() => <BillsDesk />}</AdminGate>;
}
