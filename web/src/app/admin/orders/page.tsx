"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { DispatchScreen } from "@/features/admin/DispatchScreen";

export default function Page() {
  return <AdminGate>{() => <DispatchScreen />}</AdminGate>;
}
