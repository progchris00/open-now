"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { SecurityScreen } from "@/features/admin/SecurityScreen";

/** A2 Security: recovery codes, the authenticator app, recent sign-ins. */
export default function Page() {
  return <AdminGate>{() => <SecurityScreen />}</AdminGate>;
}
