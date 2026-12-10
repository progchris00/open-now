import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomerTimeline, Receipt, receiptText, storySteps } from "../orders/OrderStory";

const base = {
  id: 1042, status: "delivered", shop: 1, shop_name: "Kape ni Juan", shop_barangay: "Poblacion", area_name: "Kalibo", rider: 3, rider_name: "Jun",
  items: [
    { id: 1, name: "Chicken adobo", options: [], note: "", unit_price: "250.00", quantity: 1, line_total: "250.00" },
    { id: 2, name: "Garlic rice", options: ["Large"], note: "Less oil", unit_price: "95.00", quantity: 3, line_total: "285.00" },
  ],
  items_total: "535.00", delivery_fee: "59.00", service_fee: "5.00", discount: "0", total: "599.00", bill: "1000.00", change: "401.00",
  customer_name: "Ana Cruz", customer_mobile: "+639171234567", barangay: "Andagao", street: "", landmark: "", delivery_note: "",
  payment_method: "cod", payment_status: "unpaid", payment_reference: "",
  needs_dispatch: false, cash_issue: "", has_pickup_photo: false, created_at: "2026-12-10T06:14:00Z",
  history: [
    { status: "new", changed_at: "2026-12-10T06:14:00Z", reason: "", undo: false, by_role: "customer", by_name: "Ana Cruz" },
    { status: "accepted", changed_at: "2026-12-10T06:16:00Z", reason: "", undo: false, by_role: "shop", by_name: "Juan" },
    { status: "preparing", changed_at: "2026-12-10T06:17:00Z", reason: "", undo: false, by_role: "shop", by_name: "Juan" },
    { status: "ready", changed_at: "2026-12-10T06:31:00Z", reason: "", undo: false, by_role: "shop", by_name: "Juan" },
    { status: "with_rider", changed_at: "2026-12-10T06:35:00Z", reason: "", undo: false, by_role: "rider", by_name: "Jun" },
    { status: "delivered", changed_at: "2026-12-10T06:52:00Z", reason: "", undo: false, by_role: "rider", by_name: "Jun" },
  ],
  cash: [], offers: [], audit: {},
};

describe("the customer's steps (UI9-3)", () => {
  it("in the customer's words, with Manila times and the time each step took", () => {
    const steps = storySteps(base as never);
    expect(steps.map((s) => s.title)).toEqual(["Checked out", "Shop accepted", "Preparing", "Ready for pickup", "With rider Jun", "Delivered"]);
    expect(steps[1].took).toBe("2 min");
    expect(steps[5].took).toBe("17 min");
    render(<CustomerTimeline order={base as never} />);
    expect(screen.getByText("38 min from order to door")).toBeTruthy();
    expect(screen.getAllByText(/2:\d\d PM/).length).toBeGreaterThan(0);
  });

  it("an undone step is struck through with its reason", () => {
    const order = {
      ...base, status: "preparing",
      history: [...base.history.slice(0, 3), { status: "accepted", changed_at: "2026-12-10T06:18:00Z", reason: "Tapped by mistake", undo: true, by_role: "shop", by_name: "Juan" }],
    };
    render(<CustomerTimeline order={order as never} />);
    const undone = screen.getByText("Back to Shop accepted");
    expect(undone.closest("li")!.className).toContain("line-through");
    expect(screen.getByText("Tapped by mistake")).toBeTruthy();
  });

  it("cancelled: the timeline stops in red and says who ended it and why", () => {
    const order = {
      ...base, status: "rejected",
      history: [base.history[0], { status: "rejected", changed_at: "2026-12-10T06:20:00Z", reason: "Out of rice", undo: false, by_role: "shop", by_name: "Juan" }],
    };
    render(<CustomerTimeline order={order as never} />);
    const box = screen.getByRole("region", { name: "Why it ended" });
    expect(within(box).getByText("Rejected by the shop (Juan)")).toBeTruthy();
    expect(within(box).getByText("Out of rice")).toBeTruthy();
    expect(screen.getByText("Shop rejected").closest("li")!.getAttribute("data-tone")).toBe("red");
  });
});

describe("the receipt (UI9-3)", () => {
  it("a thermal slip: items, fees, bold total, cash and change, rider; masked phone", () => {
    render(<Receipt order={base as never} />);
    const slip = screen.getByRole("region", { name: "Receipt" });
    expect(slip.hasAttribute("data-receipt")).toBe(true);
    expect(within(slip).getByText("Official order receipt")).toBeTruthy();
    expect(within(slip).getByText("+63 917 ••• 4567")).toBeTruthy();
    expect(within(slip).getByText("3 × Garlic rice")).toBeTruthy();
    expect(within(slip).getByText("(Large)")).toBeTruthy();
    expect(within(slip).getByText("Note: Less oil")).toBeTruthy();
    expect(within(slip).getByText("₱599.00").className).toContain("font-bold");
    expect(within(slip).getByText(/Paid ₱1,000.00 · Change ₱401.00/)).toBeTruthy();
    expect(within(slip).getByText(/Rider: Jun/)).toBeTruthy();
    expect(within(slip).queryByText("Discount")).toBeNull();
  });

  it("before delivery it is an estimate; cancelled gets a stamp", () => {
    const { rerender } = render(<Receipt order={{ ...base, status: "preparing" } as never} />);
    expect(screen.getByText("Estimate · the receipt is issued on delivery")).toBeTruthy();
    rerender(<Receipt order={{ ...base, status: "cancelled" } as never} />);
    expect(screen.getByText("CANCELLED · not charged")).toBeTruthy();
  });

  it("copy as text and print", async () => {
    const user = userEvent.setup();
    // userEvent provides its own clipboard; watch what is written to it.
    const write = vi.spyOn(navigator.clipboard, "writeText");
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(<Receipt order={base as never} />);
    await user.click(screen.getByRole("button", { name: "Copy as text" }));
    expect(write).toHaveBeenCalledWith(receiptText(base as never));
    expect(receiptText(base as never)).toContain("TOTAL ₱599.00");
    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledOnce();
  });
});

describe("facts under their steps (UI11-4)", () => {
  it("the Senior/PWD card under Checked out, the photos under Picked up and Delivered", () => {
    const order = {
      ...base,
      senior_pwd: true,
      discount: "107.00",
      discount_card: { id: 5, kind: "senior", name_on_id: "Juan Dela Cruz" },
      has_pickup_photo: true,
      pickup_photo_at: "2026-12-10T06:36:00Z",
      has_delivery_photo: true,
      delivery_photo_at: "2026-12-10T06:52:00Z",
    };
    render(<CustomerTimeline order={order as never} />);
    const checkedOut = screen.getByText("Checked out").closest("li")!;
    expect(within(checkedOut).getByText(/Senior discount · Juan Dela Cruz/)).toBeTruthy();
    expect(within(checkedOut).getByRole("link", { name: "View ID" }).getAttribute("href")).toBe("/api/admin/discount-ids/5/file");
    const pickedUp = screen.getByText("With rider Jun").closest("li")!;
    expect(within(pickedUp).getByRole("img", { name: "Pickup photo" }).getAttribute("src")).toBe("/api/admin/orders/1042/pickup-photo");
    const delivered = screen.getByText("Delivered").closest("li")!;
    expect(within(delivered).getByRole("img", { name: "Delivery photo" }).getAttribute("src")).toBe("/api/admin/orders/1042/delivery-photo");
  });

  it("no discount and no photos: nothing extra", () => {
    render(<CustomerTimeline order={{ ...base, discount_card: null, has_pickup_photo: false, has_delivery_photo: false } as never} />);
    expect(screen.queryByRole("link", { name: "View ID" })).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
