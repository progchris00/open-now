import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http } from "msw";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";

import AccountPage from "../(customer)/account/page";
import CartPage from "../(customer)/cart/page";
import CheckoutPage from "../(customer)/checkout/page";
import OrderPage from "../(customer)/orders/[id]/page";
import OrdersPage from "../(customer)/orders/page";
import HomePage from "../(customer)/page";
import ShopPage from "../(customer)/shops/[id]/page";
import SignInPage from "../sign-in/page";
import AdminApprovalsPage from "../admin/approvals/page";
import AdminBillsPage from "../admin/bills/page";
import AdminLayout from "../admin/layout";
import AdminMoneyPage from "../admin/money/page";
import AdminComplaintsPage from "../admin/complaints/page";
import AdminOrdersPage from "../admin/orders/page";
import MerchantInquiriesPage from "../merchant/inquiries/page";
import NotMinePage from "../(customer)/not-my-order/page";
import AdminLoginPage from "../admin/login/page";
import AdminReportsPage from "../admin/reports/page";
import AdminAreasPage from "../admin/areas/page";
import AdminSecurityPage from "../admin/security/page";
import AdminSettingsPage from "../admin/settings/page";
import AdminPage from "../admin/page";
import AdminShopsTodayPage from "../admin/shops-today/page";
import MerchantBillPage from "../merchant/bill/page";
import MerchantCheckInPage from "../merchant/check-in/page";
import MerchantHoursPage from "../merchant/hours/page";
import MerchantRecordsPage from "../merchant/records/page";
import MerchantLayout from "../merchant/layout";
import MerchantOrdersPage from "../merchant/orders/page";
import MerchantPage from "../merchant/page";
import MerchantProductsPage from "../merchant/products/page";
import RiderLayout from "../rider/layout";
import RiderPage from "../rider/page";
import RiderAccountPage from "../rider/me/page";
import RiderEarningsPage from "../rider/wallet/page";


const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => notFound(),
}));

function withQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  // Keep every API call pending: each page shows its loading state.
  server.use(http.all(`${API}/api/*`, () => new Promise<never>(() => {})));
});

describe("every route renders its loading state", () => {
  it.each([
    ["home", HomePage],
    ["cart", CartPage],
    ["checkout", CheckoutPage],
    ["orders", OrdersPage],
    ["account", AccountPage],
    ["merchant", MerchantPage],
    ["merchant orders", MerchantOrdersPage],
    ["merchant products", MerchantProductsPage],
    ["merchant hours", MerchantHoursPage],
    ["merchant check-in", MerchantCheckInPage],
    ["rider", RiderPage],
    ["rider wallet", RiderEarningsPage],
    ["rider me", RiderAccountPage],
    ["admin approvals", AdminApprovalsPage],
    ["admin dashboard", AdminPage],
    ["admin shops today", AdminShopsTodayPage],
    ["admin bills", AdminBillsPage],
    ["admin money", AdminMoneyPage],
    ["admin reports", AdminReportsPage],
    ["admin settings", AdminSettingsPage],
    ["admin security", AdminSecurityPage],
    ["admin areas", AdminAreasPage],
    ["admin complaints", AdminComplaintsPage],
    ["merchant inquiries", MerchantInquiriesPage],
    ["merchant bill", MerchantBillPage],
    ["merchant records", MerchantRecordsPage],
  ])("%s", (_name, Page) => {
    render(withQuery(<Page />));

    expect(screen.getAllByRole("status").length + screen.queryAllByText(/empty/i).length).toBeGreaterThan(0);
  });

  it("the admin sign-in page shows its form", () => {
    render(withQuery(<AdminLoginPage />));
    expect(screen.getByRole("heading", { name: "Sign in to the desk" })).toBeTruthy();
  });

  it("the not-my-order page shows its form", () => {
    render(withQuery(<NotMinePage />));
    expect(screen.getByRole("heading", { name: "I didn't place this order" })).toBeTruthy();
  });

  it("server pages read their params", async () => {
    const shop = (await ShopPage({ params: Promise.resolve({ id: "7" }) })) as ReactElement;
    const order = (await OrderPage({ params: Promise.resolve({ id: "42" }) })) as ReactElement;
    const signIn = (await SignInPage({
      searchParams: Promise.resolve({ next: "/cart" }),
    })) as ReactElement;

    const adminOrders = (await AdminOrdersPage({
      searchParams: Promise.resolve({ id: "42" }),
    })) as ReactElement;

    render(withQuery(<>{shop}{order}{signIn}{adminOrders}</>));
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: /Welcome!\s*Sign in or sign up/ })).toBeTruthy();
  });

  it("server pages refuse ids that are not numbers", async () => {
    await expect(ShopPage({ params: Promise.resolve({ id: "abc" }) })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    await expect(OrderPage({ params: Promise.resolve({ id: "-1" }) })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  it.each([
    ["merchant", MerchantLayout],
    ["rider", RiderLayout],
  ])("%s layout wraps the page in the role shell", async (name, Layout) => {
    // UI74: the rider chrome waits for a signed-in session.
    server.use(http.get(`${API}/api/auth/me`, () => Response.json({ role: name, mobile: "+639171234567", name: "Juan Cruz", status: "active" })));
    render(withQuery(<Layout><p>Inside</p></Layout>));

    expect(screen.getByText("Inside")).toBeTruthy();
    expect(await screen.findByRole("navigation", { name: "Main" })).toBeTruthy();
  });

  it("admin layout wraps the page in the admin console's own frame (UI4-2)", () => {
    const { container } = render(withQuery(<AdminLayout><p>Inside</p></AdminLayout>));

    expect(screen.getByText("Inside")).toBeTruthy();
    expect(container.querySelector("[data-admin]")).toBeTruthy();
    expect(screen.getAllByRole("navigation", { name: "Admin pages" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
  });
});
