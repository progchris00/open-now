import { CustomerPaused } from "@/features/account/CustomerPaused";
import { AppShell } from "@/features/shell/AppShell";
import { ModeSwitch } from "@/features/shell/ModeSwitch";

export default function CustomerLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <AppShell role="customer" header={<ModeSwitch area="customer" className="ml-auto" />}>
      {children}
      {/* UI58: paused by an admin: why, and customer service. */}
      <CustomerPaused />
    </AppShell>
  );
}
