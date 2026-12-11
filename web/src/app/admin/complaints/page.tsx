"use client";

import { ComplaintsDesk } from "@/admin/trust/ComplaintsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-8 Complaints and blocked numbers. */
export default function Page() {
  return <AdminGate>{() => <ComplaintsDesk />}</AdminGate>;
}
