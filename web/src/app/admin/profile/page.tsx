"use client";

import { ProfileDesk } from "@/admin/profile/ProfileDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI7-1 Profile. */
export default function Page() {
  return <AdminGate>{() => <ProfileDesk />}</AdminGate>;
}
