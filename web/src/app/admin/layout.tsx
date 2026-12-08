import { AdminFrame } from "@/admin/shell/AdminFrame";

/** UI4-2: the admin console has its own frame, not the shared AppShell. */
export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AdminFrame>{children}</AdminFrame>;
}
