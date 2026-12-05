"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { ComplaintsScreen } from "@/features/support/ComplaintsScreen";

export default function Page() {
  return <AdminGate>{() => <ComplaintsScreen />}</AdminGate>;
}
