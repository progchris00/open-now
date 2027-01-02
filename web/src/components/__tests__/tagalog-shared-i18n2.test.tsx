import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import { OtpInput } from "@/admin/ui/otp";
import { DateInput, weekdayHeads } from "@/components/ui/date-input";
import { rangeLabel } from "@/components/ui/date-range-input";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { CodeForm } from "@/features/auth/CodeForm";
import { FIL } from "@/i18n/fil";
import { I18nProvider } from "@/i18n/I18nProvider";
import { pageTitle } from "@/lib/pageTitle";
import { renderWithQuery } from "@/test/render";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }));

const fil = (ui: ReactNode) => (
  <I18nProvider locale="fil" messages={FIL}>
    {ui}
  </I18nProvider>
);

describe("I18N-2: the shared kit in Tagalog", () => {
  it("dialogs, loading and error states", () => {
    render(
      fil(
        <>
          <Dialog title="x" onClose={() => {}}>
            <p>body</p>
          </Dialog>
          <LoadingState />
          <ErrorState message="m" onRetry={() => {}} />
        </>,
      ),
    );
    expect(screen.getAllByRole("button", { name: "Isara" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Naglo-load…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Subukan ulit" })).toBeTruthy();
  });

  it("the sign-in code form", () => {
    renderWithQuery(fil(<CodeForm onSignedIn={() => {}} />));
    expect(screen.getByLabelText("Mobile number")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ipadala ang code" })).toBeTruthy();
  });

  it("code boxes are named in Tagalog and marked for the entry stage", () => {
    render(fil(<OtpInput label="Code" value="" onChange={() => {}} />));
    const first = screen.getByLabelText("Numero 1 ng 6");
    expect(first.getAttribute("data-otp-digit")).toBe("1");
  });

  it("calendars use Tagalog names; English keeps today's wording", () => {
    render(fil(<DateInput value="2026-12-03" onChange={() => {}} />));
    fireEvent.click(screen.getByRole("button", { name: "Buksan ang kalendaryo" }));
    const dialog = screen.getByRole("dialog", { name: "Pumili ng petsa" });
    expect(within(dialog).getByRole("button", { name: "Ngayon" })).toBeTruthy();
    expect(within(dialog).getByText(/Disyembre/)).toBeTruthy();
    expect(weekdayHeads()).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]);
    expect(rangeLabel("2026-12-03", "2026-12-09")).toBe("Dec 3 – Dec 9, 2026");
  });

  it("error pages", () => {
    const { unmount } = render(fil(<NotFound />));
    expect(screen.getByRole("heading", { name: "Hindi makita ang page" })).toBeTruthy();
    unmount();
    render(fil(<ErrorPage reset={() => {}} />));
    expect(screen.getByRole("heading", { name: "May nangyaring mali" })).toBeTruthy();
  });

  it("tab titles translate the page name, not the brand", () => {
    const t = (text: string) => FIL[text] ?? text;
    expect(pageTitle("/admin/riders", t)).toBe("Openow Admin | Mga rider");
    expect(pageTitle("/admin/riders")).toBe("Openow Admin | Riders");
  });
});
