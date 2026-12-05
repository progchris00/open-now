"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { DashboardScreen } from "@/features/admin/DashboardScreen";

export default function Page() {
  return <AdminGate>{() => <DashboardScreen />}</AdminGate>;
}
