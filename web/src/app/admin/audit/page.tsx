"use client";

import { AuditDesk } from "@/admin/audit/AuditDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI7-3 Audit log. */
export default function Page() {
  return <AdminGate>{() => <AuditDesk />}</AdminGate>;
}
