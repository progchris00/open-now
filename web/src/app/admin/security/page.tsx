"use client";

import { SecurityDesk } from "@/admin/security/SecurityDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-11 Security. */
export default function Page() {
  return <AdminGate>{() => <SecurityDesk />}</AdminGate>;
}
