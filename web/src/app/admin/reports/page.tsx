"use client";

import { ReportsDesk } from "@/admin/reports/ReportsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-9 Reports. */
export default function Page() {
  return <AdminGate>{() => <ReportsDesk />}</AdminGate>;
}
