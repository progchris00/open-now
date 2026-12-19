"use client";

import { ApprovalsDesk } from "@/admin/approvals/ApprovalsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-5 Approvals. */
export default function Page() {
  return <AdminGate>{() => <ApprovalsDesk />}</AdminGate>;
}
