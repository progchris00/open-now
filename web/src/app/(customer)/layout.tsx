import { AppShell } from "@/features/shell/AppShell";
import { ModeSwitch } from "@/features/shell/ModeSwitch";

export default function CustomerLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="customer" header={<ModeSwitch area="customer" className="ml-auto" />}>{children}</AppShell>;
}
