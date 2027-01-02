"use client";

import { NotificationsDesk } from "@/admin/notifications/NotificationsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI27-2 Notifications. */
export default function Page() {
  return <AdminGate>{() => <NotificationsDesk />}</AdminGate>;
}
