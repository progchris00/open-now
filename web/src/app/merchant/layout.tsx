import { AppShell } from "@/features/shell/AppShell";

export default function MerchantLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="merchant">{children}</AppShell>;
}
