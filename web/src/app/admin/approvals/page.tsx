"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { ApprovalsScreen } from "@/features/admin/ApprovalsScreen";

export default function Page() {
  return <AdminGate>{() => <ApprovalsScreen />}</AdminGate>;
}
