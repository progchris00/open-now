"use client";

import { TeamDesk } from "@/admin/team/TeamDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI34-1 Admin team. */
export default function Page() {
  return <AdminGate>{() => <TeamDesk />}</AdminGate>;
}
