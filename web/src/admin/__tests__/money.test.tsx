import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { BillsDesk, lastFullMonth, monthParam, shopKey, validAmount } from "../money/BillsDesk";
import { caseKey, CashDesk, localToday } from "../money/CashDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ pathname: "/admin/money", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const CASE = {
  id: 41, status: "delivered", shop_name: "Kape Kalibo", total: "250.00", cash_issue: "Shop says the rider paid ₱200, not ₱250.",
  created_at: "2026-12-06T02:00:00Z",
  cash: [{ amount: "200.00", type: "order_payment", from_party: "rider", to_party: "shop", reason: "", created_at: "2026-12-06T03:00:00Z" }],
};
const PAYMENT = { id: 50, shop_name: "Inasal Haus", total: "180.00", problem: "refund_due", payment_due_at: null, refund_due_at: "2026-12-07T02:00:00Z", created_at: "2026-12-06T02:00:00Z" };
const TOTALS = { cash_collected: "5000.00", paid_to_shops: "4200.00", delivery_fees: "600.00", return_fees: "30.00", openow_fees: "170.00", delivered_orders: 21 };

const row = (over: Record<string, unknown>) => ({
  shop_id: 1, shop_name: "Lola's Kitchen", delivered_orders: 3, income: "300.00", discounts: "20.00",
  online_income: "100.00", cash_income: "200.00", fees_owed: "314.00", bill_id: 11, bill_status: "open", due_date: "2026-12-07", ...over,
});
const ROWS = [
  row({}),
  row({ shop_id: 2, shop_name: "Kape Tayo", income: "900.00", fees_owed: "50.00", bill_id: 12, bill_status: "overdue" }),
  row({ shop_id: 3, shop_name: "Bakery", income: "120.00", fees_owed: "400.00", bill_id: 13, bill_status: "paid" }),
];
const INCOME_TOTALS = { delivered_orders: 9, income: "1320.00", discounts: "60.00", online_income: "300.00", cash_income: "600.00", fees_owed: "764.00" };
const BILL = (id: number, balance: string, status: string) => ({ id, shop_name: id === 12 ? "Kape Tayo" : "Lola's Kitchen", balance, status, month: "2026-11-01" });

let posts: { url: string; body: unknown }[] = [];
let months: string[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  nav.pathname = "/admin/money";
  posts = [];
  months = [];
  server.use(
    http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json([CASE])),
    http.post(`${API}/api/admin/cash-cases/41`, async ({ request }) => {
      posts.push({ url: "decide-41", body: await request.json() });
      return HttpResponse.json({});
    }),
    http.get(`${API}/api/admin/money/payments`, () => HttpResponse.json({ results: [PAYMENT], next_page: 2 })),
    http.get(`${API}/api/admin/money/returns`, () =>
      HttpResponse.json({ results: [{ id: 7, shop_name: "Kape Tayo", items_total: "180.00", return_fee: "30.00", created_at: "2026-12-06T03:00:00Z" }], next_page: null }),
    ),
    http.get(`${API}/api/admin/money/totals`, () => HttpResponse.json(TOTALS)),
    http.get(`${API}/api/admin/bills`, () => HttpResponse.json([BILL(11, "314.00", "open"), BILL(12, "50.00", "overdue")])),
    http.get(`${API}/api/admin/bills/income`, ({ request }) => {
      const month = new URL(request.url).searchParams.get("month")!;
      months.push(month);
      return HttpResponse.json({ month, so_far: false, rows: ROWS, totals: INCOME_TOTALS });
    }),
    http.get(`${API}/api/admin/bills/income/:shop/orders`, () =>
      HttpResponse.json([{ id: 88, created_at: "2026-11-04T03:00:00Z", items_total: "450.00", discount: "10.00", service_fee: "5.00", payment_method: "cod" }]),
    ),
    http.post(`${API}/api/admin/bills/12/payments`, async ({ request }) => {
      posts.push({ url: "pay-12", body: await request.json() });
      return HttpResponse.json({});
    }),
  );
});

function render(ui: React.ReactNode) {
  return renderWithQuery(<AdminRoot>{ui}</AdminRoot>);
}

describe("money helpers (UI4-7)", () => {
  it("months, keys, amounts and today", () => {
    expect(lastFullMonth(new Date(2027, 0, 15))).toBe("2026-12-01");
    expect(monthParam("2026-10", new Date(2026, 11, 8))).toBe("2026-10-01");
    expect(monthParam("2026-13", new Date(2026, 11, 8))).toBe("2026-11-01");
    expect(monthParam(null, new Date(2026, 11, 8))).toBe("2026-11-01");
    expect(caseKey("case-41")).toBe(41);
    expect(caseKey("order-41")).toBeNull();
    expect(shopKey("shop-3")).toBe(3);
    expect(validAmount("50", "50.00")).toBeNull();
    expect(validAmount("50.5", "50.00")).toMatch(/More than the balance/);
    expect(validAmount("0", "50.00")).toMatch(/above zero/);
    expect(validAmount("1.234", "50.00")).toMatch(/above zero/);
    expect(localToday(new Date(2026, 11, 8, 23, 30))).toBe("2026-12-08");
  });
});

describe("cash & payments (UI4-7)", () => {
  it("starts on cash problems; a case opens in the drawer through the URL", async () => {
    const user = userEvent.setup();
    render(<CashDesk />);
    const table = await screen.findByRole("table", { name: "Cash problems" });
    // UI22-1: the lists are a Show list (counts come from the summary).
    expect(screen.getByRole("radio", { name: /Cash problems/ }).getAttribute("aria-checked")).toBe("true");
    await user.click(within(table).getByRole("button", { name: "#41" }));
    expect(router.replace).toHaveBeenCalledWith("/admin/money?open=case-41", { scroll: false });
  });

  it("decide: a note, an optional correcting record, a confirm, one request", async () => {
    nav.search = "open=case-41";
    const user = userEvent.setup();
    render(<CashDesk />);
    const drawer = await screen.findByRole("dialog", { name: "Cash problem, order #41" });
    expect(within(drawer).getByText("order payment: rider to shop")).toBeTruthy();
    await user.type(within(drawer).getByLabelText("Decision note"), "Rider confirmed ₱50 short");
    await user.click(within(drawer).getByLabelText("Add a correcting record"));
    await user.type(within(drawer).getByLabelText("Amount (₱)"), "50");
    await user.selectOptions(within(drawer).getByLabelText("To"), "rider");
    expect(within(drawer).getByText("From and To must differ.")).toBeTruthy();
    expect((within(drawer).getByRole("button", { name: "Close the case" }) as HTMLButtonElement).disabled).toBe(true);
    await user.selectOptions(within(drawer).getByLabelText("To"), "shop");
    await user.click(within(drawer).getByRole("button", { name: "Close the case" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/correcting record of ₱50.00 from rider to shop/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Close the case" }));
    expect(await screen.findByText("Case on order #41 closed")).toBeTruthy();
    expect(posts).toEqual([
      { url: "decide-41", body: { note: "Rider confirmed ₱50 short", correction: { amount: "50.00", from_party: "rider", to_party: "shop" } } },
    ]);
  });

  it("online payments: what each needs, server pages", async () => {
    nav.search = "tab=payments";
    render(<CashDesk />);
    const table = await screen.findByRole("table", { name: "Online payments that need you" });
    expect(within(table).getByText("Refund due").className).toContain("text-ad-red");
    expect(within(table).getByText(/Refund by/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Older" })).toBeTruthy();
  });

  it("returns and the day totals as a ledger from the server", async () => {
    nav.search = "tab=returns";
    const { unmount } = render(<CashDesk />);
    expect(within(await screen.findByRole("table", { name: "Items going back to shops" })).getByText("₱30.00")).toBeTruthy();
    unmount();
    nav.search = "tab=totals";
    render(<CashDesk />);
    expect(await screen.findByText("₱5,000.00")).toBeTruthy();
    expect(screen.getByText("Delivered orders").nextSibling?.textContent).toBe("21");
  });
});

describe("monthly bills (UI4-7)", () => {
  beforeEach(() => {
    nav.pathname = "/admin/bills";
  });

  it("UI42-4 bills say who recorded the last payments", async () => {
    render(<BillsDesk />);
    expect((await screen.findByRole("button", { name: "Payments recorded recently" })).closest("header")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Payments recorded recently" })).toBeNull();
  });

  it("the month from the URL, a summary from the server totals, overdue in amber", async () => {
    nav.search = "month=2026-11";
    render(<BillsDesk />);
    await screen.findByRole("table", { name: "Shop income and bills for November 2026" });
    expect(months).toContain("2026-11-01");
    const summary = screen.getByText(/shops earned/);
    expect(summary.textContent).toBe("In November 2026, shops earned ₱1,320.00 from 9 delivered orders and owe Openow ₱764.00. 1 bill is overdue.");
    expect(screen.getByRole("link", { name: "Export CSV" }).getAttribute("href")).toBe("/api/admin/bills/income?month=2026-11-01&export=csv");
  });

  it("filters by bill and sorts by income", async () => {
    nav.search = "month=2026-11&bills=overdue";
    const user = userEvent.setup();
    const { unmount } = render(<BillsDesk />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row").slice(1).map((r) => r.getAttribute("aria-label"))).toEqual(["Kape Tayo"]);
    unmount();
    nav.search = "month=2026-11";
    render(<BillsDesk />);
    await user.click(await screen.findByRole("button", { name: "Income" }));
    await user.click(screen.getByRole("button", { name: /Income/ }));
    expect(within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => r.getAttribute("aria-label"))).toEqual(["Kape Tayo", "Lola's Kitchen", "Bakery"]);
  });

  it("a shop's drawer: bill, orders, and recording a payment with a balance check", async () => {
    nav.search = "month=2026-11&open=shop-2";
    const user = userEvent.setup();
    render(<BillsDesk />);
    const drawer = await screen.findByRole("dialog", { name: "Kape Tayo, November 2026" });
    expect(await within(drawer).findByText(/#88/)).toBeTruthy();
    const amount = within(drawer).getByLabelText("Amount (₱)");
    expect((amount as HTMLInputElement).value).toBe("50.00");
    await user.clear(amount);
    await user.type(amount, "60");
    expect(within(drawer).getByText("More than the balance of ₱50.00.")).toBeTruthy();
    await user.clear(amount);
    await user.type(amount, "50");
    await user.type(within(drawer).getByLabelText("Receipt number"), "R-1001");
    await user.type(within(drawer).getByLabelText("Collected by"), "Ana");
    await user.click(within(drawer).getByRole("button", { name: "Record payment" }));
    const dialog = screen.getByRole("alertdialog", { name: "Record ₱50.00 from Kape Tayo?" });
    expect(within(dialog).getByText("Balance ₱0.00")).toBeTruthy();
    await user.dblClick(within(dialog).getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText("Payment recorded for Kape Tayo")).toBeTruthy();
    expect(posts).toEqual([{ url: "pay-12", body: { amount: "50.00", receipt_number: "R-1001", coordinator: "Ana" } }]);
  });

  it("a paid bill has no payment form; bills down shows a retry", async () => {
    nav.search = "month=2026-11&open=shop-3";
    const { unmount } = render(<BillsDesk />);
    const drawer = await screen.findByRole("dialog", { name: "Bakery, November 2026" });
    expect(within(drawer).getByText("Paid")).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: "Record payment" })).toBeNull();
    unmount();
    server.use(http.get(`${API}/api/admin/bills/income`, () => HttpResponse.json({}, { status: 500 })));
    nav.search = "";
    render(<BillsDesk />);
    expect(await screen.findByText("Bills could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});
