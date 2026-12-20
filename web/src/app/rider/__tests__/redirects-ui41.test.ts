import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

import AccountPage from "../account/page";
import EarningsPage from "../earnings/page";

describe("old rider addresses keep working (UI41-1)", () => {
  it("Earnings goes to Wallet and Account goes to Me", () => {
    EarningsPage();
    AccountPage();
    expect(redirect.mock.calls).toEqual([["/rider/wallet"], ["/rider/me"]]);
  });
});
