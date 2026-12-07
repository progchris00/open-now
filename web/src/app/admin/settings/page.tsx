"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { AuditScreen } from "@/features/admin/AuditScreen";
import { SettingsScreen } from "@/features/admin/SettingsScreen";

/**
 * A9 Settings and audit log (UI3-1). Desktop: the settings with the audit log
 * pinned beside them as "Recent changes"; phone: the log follows the list.
 */
export default function Page() {
  return (
    <AdminGate>
      {() => (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
          <SettingsScreen />
          <aside aria-label="Audit log">
            <AuditScreen />
          </aside>
        </div>
      )}
    </AdminGate>
  );
}
