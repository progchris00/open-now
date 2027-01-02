import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { fill, msg, pickLocale, richText, translate } from "../core";
import { FIL } from "../fil";
import { I18nProvider, useLocale, useT } from "../I18nProvider";
import { LanguageSwitch } from "../LanguageSwitch";

const router = { refresh: vi.fn(), replace: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/join" }));

describe("I18N-1: the English text is the key", () => {
  it("translates, falls back to English, and fills {placeholders}", () => {
    const messages = { "Go online": "Mag-online", "Sent {date}": "Naipadala noong {date}" };
    expect(translate(messages, "Go online")).toBe("Mag-online");
    expect(translate(messages, "Not in the dictionary")).toBe("Not in the dictionary");
    expect(translate(messages, "Sent {date}", { date: "Ene 2" })).toBe("Naipadala noong Ene 2");
    expect(fill("{n} of {total}", { n: 2, total: 4 })).toBe("2 of 4");
    expect(msg("Cart")).toBe("Cart");
  });

  it("rich text puts elements where the {placeholders} are", () => {
    render(<p>{richText("Agree to our {link}.", { link: <a href="/privacy">privacy notice</a> })}</p>);
    expect(screen.getByText("privacy notice").closest("p")!.textContent).toBe("Agree to our privacy notice.");
  });

  it("the cookie wins; otherwise the browser's Tagalog or Filipino; otherwise English", () => {
    expect(pickLocale("fil", "en-US")).toBe("fil");
    expect(pickLocale("en", "fil-PH")).toBe("en");
    expect(pickLocale(undefined, "fil-PH,fil;q=0.9")).toBe("fil");
    expect(pickLocale(undefined, "en-US,tl;q=0.8")).toBe("fil");
    expect(pickLocale(undefined, "en-US,en;q=0.9")).toBe("en");
    expect(pickLocale("xx", null)).toBe("en");
  });

  it("the provider gives t() and the locale; nested providers add their own words", () => {
    function Probe() {
      const t = useT();
      return (
        <p>
          {useLocale()} {t("Sign in")} {t("Wallet")}
        </p>
      );
    }
    render(
      <I18nProvider locale="fil" messages={{ "Sign in": "Mag-sign in" }}>
        <I18nProvider locale="fil" messages={{ Wallet: "Pitaka" }}>
          <Probe />
        </I18nProvider>
      </I18nProvider>,
    );
    expect(screen.getByText("fil Mag-sign in Pitaka")).toBeTruthy();
  });

  it("without a provider (tests, English) t() is the English text", () => {
    function Probe() {
      return <p>{useT()("Sign in")}</p>;
    }
    render(<Probe />);
    expect(screen.getByText("Sign in")).toBeTruthy();
  });

  it("the switch: English and Tagalog, each in its own language; choosing sets the cookie, <html lang> and refreshes", async () => {
    render(
      <I18nProvider locale="en" messages={{}}>
        <LanguageSwitch />
      </I18nProvider>,
    );
    const group = screen.getByRole("radiogroup", { name: "Language" });
    const english = screen.getByRole("radio", { name: "English" });
    const tagalog = screen.getByRole("radio", { name: "Tagalog" });
    expect(group).toBeTruthy();
    expect(english.getAttribute("aria-checked")).toBe("true");
    expect(tagalog.getAttribute("lang")).toBe("fil");
    await userEvent.click(tagalog);
    expect(document.cookie).toContain("openow_lang=fil");
    expect(document.documentElement.lang).toBe("fil");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("the Tagalog dictionary keeps every {placeholder} of its English key", () => {
    for (const [english, tagalog] of Object.entries(FIL)) {
      const want = (english.match(/\{\w+\}/g) ?? []).sort();
      const got = (tagalog.match(/\{\w+\}/g) ?? []).sort();
      expect([english, got]).toEqual([english, want]);
      expect(tagalog.trim()).not.toBe("");
    }
  });
});
