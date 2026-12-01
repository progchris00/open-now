import { AppShell } from "@/features/shell/AppShell";
import { ModeSwitch } from "@/features/shell/ModeSwitch";

export default function MerchantLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="merchant" header={<ModeSwitch area="merchant" className="ml-auto" />}>{children}</AppShell>;
}
