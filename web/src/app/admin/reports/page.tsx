"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { ReportsScreen } from "@/features/admin/ReportsScreen";

export default function Page() {
  return <AdminGate>{() => <ReportsScreen />}</AdminGate>;
}
