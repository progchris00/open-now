import { THEME_SCRIPT } from "@/features/rider/kit/theme-script";
import { AppShell } from "@/features/shell/AppShell";
import { ModeSwitch } from "@/features/shell/ModeSwitch";

export default function RiderLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      {/* UI41: the rider's Day or Night ride theme, set before paint (no white flash at night). */}
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <AppShell role="rider" header={<ModeSwitch area="rider" className="ml-auto" />}>
        {children}
      </AppShell>
    </>
  );
}
