"use client";

import { MessagesDesk } from "@/admin/messages/MessagesDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI16-5 Messages. */
export default function Page() {
  return <AdminGate>{() => <MessagesDesk />}</AdminGate>;
}
