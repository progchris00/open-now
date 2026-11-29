import { AppShell } from "@/features/shell/AppShell";

export default function RiderLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="rider">{children}</AppShell>;
}
