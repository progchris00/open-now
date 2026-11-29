import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ComplaintsScreen } from "../ComplaintsScreen";
import { InquiryForm } from "../InquiryForm";
import { InquiriesInbox } from "../InquiriesInbox";
import { NotMineForm } from "../NotMineForm";
import { ReportProblem } from "../ReportProblem";


vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  server.use(
    http.post(`${API}/api/*`, async ({ request }) => {
      posts.push({ url: new URL(request.url).pathname, body: await request.json() });
      return HttpResponse.json({ id: 1, status: "open", type: "missing_item" }, { status: 201 });
    }),
  );
});

describe("ReportProblem (C7a)", () => {
  it("sends the problem with details", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ReportProblem orderId={42} />);

    await user.click(screen.getByRole("button", { name: "Report a problem" }));
    await user.selectOptions(screen.getByLabelText("What went wrong"), "missing_item");
    await user.type(screen.getByLabelText("Tell us more"), "No rice");
    await user.click(screen.getByRole("button", { name: "Send report" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/complaints",
        body: { order: 42, type: "missing_item", details: "No rice" },
      }),
    );
    expect(await screen.findByText(/We got your report/)).toBeTruthy();
  });
});

describe("NotMineForm (C7b)", () => {
  it("reports an order the person did not place", async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotMineForm />);

    await user.type(screen.getByLabelText("Order number from the text"), "42");
    await user.type(screen.getByLabelText("Your mobile number"), "09171234567");
    await user.click(screen.getByRole("button", { name: "Report it" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/complaints/not-mine",
        body: { order: 42, mobile: "09171234567", details: "" },
      }),
    );
  });
});

describe("InquiryForm (C8b)", () => {
  it("sends a question to a service business", async () => {
    const user = userEvent.setup();
    renderWithQuery(<InquiryForm shopId={7} shopName="Barber" />);

    await user.type(screen.getByLabelText("Your name"), "Juan");
    await user.type(screen.getByLabelText("Mobile number"), "09171234567");
    await user.type(screen.getByLabelText("Your question"), "Open Sunday?");
    await user.click(screen.getByRole("button", { name: "Send inquiry" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/inquiries",
        body: { shop: 7, name: "Juan", mobile: "09171234567", message: "Open Sunday?" },
      }),
    );
    expect(await screen.findByText(/Barber will call or text you/)).toBeTruthy();
  });
});

describe("InquiriesInbox (merchant)", () => {
  it("lists inquiries with a number to call", async () => {
    server.use(
      http.get(`${API}/api/merchant/inquiries`, () =>
        HttpResponse.json([
          { id: 1, shop: 7, name: "Juan", mobile: "+639171234567", message: "Open Sunday?", created_at: "2026-11-30T09:00:00+08:00" },
        ]),
      ),
    );
    renderWithQuery(<InquiriesInbox />);

    expect(await screen.findByText("Open Sunday?")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call Juan" }).getAttribute("href")).toBe("tel:+639171234567");
  });
});

describe("ComplaintsScreen (A7)", () => {
  it("resolves a complaint and blocks a number", async () => {
    server.use(
      http.get(`${API}/api/admin/complaints`, () =>
        HttpResponse.json([
          { id: 5, order: 42, type: "not_my_order", details: "Not me", status: "open", resolution: "", created_at: "2026-11-30T09:00:00+08:00" },
        ]),
      ),
      http.get(`${API}/api/admin/blocks`, () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderWithQuery(<ComplaintsScreen />);

    const card = (await screen.findByText("Not me")).closest("article")!;
    await user.type(within(card).getByLabelText("Resolution"), "Order cancelled");
    await user.click(within(card).getByRole("button", { name: "Resolve" }));
    await user.type(screen.getByLabelText("Number to block"), "09171234567");
    await user.type(screen.getByLabelText("Why"), "Pranks");
    await user.click(screen.getByRole("button", { name: "Block" }));

    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toEqual([
        "/api/admin/complaints/5/resolve",
        "/api/admin/blocks",
      ]),
    );
  });
});
