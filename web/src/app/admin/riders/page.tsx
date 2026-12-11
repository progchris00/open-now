"use client";

import { RidersDesk } from "@/admin/riders/RidersDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI15-7 Riders. */
export default function Page() {
  return <AdminGate>{() => <RidersDesk />}</AdminGate>;
}
