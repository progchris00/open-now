"use client";

import { Desk } from "@/admin/desk/Desk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-3 The desk. */
export default function Page() {
  return <AdminGate>{() => <Desk />}</AdminGate>;
}
