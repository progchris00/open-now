"use client";

import { SettingsDesk } from "@/admin/settings/SettingsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-10 Settings and the audit log. */
export default function Page() {
  return <AdminGate>{() => <SettingsDesk />}</AdminGate>;
}
