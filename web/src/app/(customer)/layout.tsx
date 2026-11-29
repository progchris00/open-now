import { AppShell } from "@/features/shell/AppShell";

export default function CustomerLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="customer">{children}</AppShell>;
}
