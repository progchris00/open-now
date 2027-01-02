import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import JoinLayout from "@/app/join/layout";
import { FIL } from "@/i18n/fil";
import { I18nProvider } from "@/i18n/I18nProvider";

import { JoinScreen } from "../JoinScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/join", useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }));

describe("I18N-1: the entry pages in Tagalog", () => {
  it("Join reads in Tagalog: the question, the doors, the footer; the switch is in the header", () => {
    render(
      <I18nProvider locale="fil" messages={FIL}>
        <JoinLayout>
          <JoinScreen />
        </JoinLayout>
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Paano mo gagamitin ang Openow?" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Gusto kong" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Magbenta, bilang tindahan" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Magsimulang mag-order" })).toBeTruthy();
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("radiogroup", { name: "Wika" })).toBeTruthy();
    expect(within(banner).getByRole("link", { name: "Mag-sign in" })).toBeTruthy();
    expect(within(screen.getByRole("contentinfo")).getByRole("navigation", { name: "Para sa rider" })).toBeTruthy();
  });
});
