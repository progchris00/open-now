"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { AuditScreen } from "@/features/admin/AuditScreen";
import { SettingsScreen } from "@/features/admin/SettingsScreen";

/** A9 Settings and audit log. Desktop: side by side. */
export default function Page() {
  return (
    <AdminGate>
      {() => (
        <div className="grid gap-8 xl:grid-cols-2 xl:items-start">
          <SettingsScreen />
          <AuditScreen />
        </div>
      )}
    </AdminGate>
  );
}
