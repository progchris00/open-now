import { AppShell } from "@/features/shell/AppShell";
import { ModeSwitch } from "@/features/shell/ModeSwitch";

export default function RiderLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell role="rider" header={<ModeSwitch area="rider" className="ml-auto" />}>{children}</AppShell>;
}
