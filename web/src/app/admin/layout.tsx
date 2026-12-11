import { AdminFrame } from "@/admin/shell/AdminFrame";

import { adminFontClass } from "./fonts";

/** UI4-2: the admin console has its own frame, not the shared AppShell.
 * UI5-0: the font variables sit on a wrapper that adds no box. */
export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`${adminFontClass} contents`}>
      <AdminFrame>{children}</AdminFrame>
    </div>
  );
}
