import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { NAV } from "@/features/shell/nav";
import { pageTitle } from "@/lib/pageTitle";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderChatPage } from "../OrderChatPage";
import { RiderInbox } from "../RiderInbox";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/messages", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const now = new Date().toISOString();
const SUPPORT = { kind: "support", order_id: null, title: "Openow support", subtitle: "Customer service", last_message: "We fixed it", last_from_me: false, last_at: now, unread: 1, open: true };
const ORDER = { kind: "order", order_id: 12, title: "Maria", subtitle: "Order #12 from Lola's Kitchen", last_message: "On my way", last_from_me: true, last_at: now, unread: 0, open: true };
const ENDED = { ...ORDER, order_id: 9, title: "Ben", subtitle: "Order #9 from Kape", last_message: "Thanks!", last_from_me: false, unread: 2, open: false };

describe("UI77 rider inbox", () => {
  it("lists Openow support first, then customer chats, like Messenger", async () => {
    server.use(http.get(`${API}/api/rider/chats`, () => HttpResponse.json([SUPPORT, ORDER, ENDED])));
    renderWithQuery(<RiderInbox />);
    expect(await screen.findByRole("heading", { name: "Messages" })).toBeTruthy();
    const rows = within(await screen.findByRole("list", { name: "Conversations" })).getAllByRole("link");
    expect(rows).toHaveLength(3);
    expect(rows[0].getAttribute("href")).toBe("/rider/support/chat");
    expect(rows[0].textContent).toContain("Openow support");
    expect(rows[1].getAttribute("href")).toBe("/rider/messages/12");
    expect(rows[1].textContent).toContain("You: On my way");
    expect(rows[1].textContent).toContain("Order #12 from Lola's Kitchen");
    expect(rows[2].textContent).toContain("Delivery ended");
    expect(rows[2].textContent).toMatch(/Ben.*2 unread/);
  });

  it("with only support, says where customer chats will appear", async () => {
    server.use(http.get(`${API}/api/rider/chats`, () => HttpResponse.json([{ ...SUPPORT, last_message: "", last_at: null, unread: 0 }])));
    renderWithQuery(<RiderInbox />);
    expect(await screen.findByText(/Chats with customers appear here while you carry their order/)).toBeTruthy();
  });

  it("a closed or unknown order chat says so, with a way back", async () => {
    server.use(http.get(`${API}/api/rider/orders/77/chat`, () => HttpResponse.json({ detail: "x" }, { status: 404 })));
    renderWithQuery(<OrderChatPage orderId={77} />);
    expect(await screen.findByText("This chat has closed.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Back to Messages/ }).getAttribute("href")).toBe("/rider/messages");
  });

  it("an order chat opens full screen with the customer's name and quick replies", async () => {
    server.use(
      http.get(`${API}/api/rider/chats`, () => HttpResponse.json([SUPPORT, ORDER])),
      http.get(`${API}/api/rider/orders/12/chat`, () =>
        HttpResponse.json({ order_id: 12, open: true, rider_name: "Juan", shop_name: "Lola's Kitchen", unread: 0, messages: [{ id: 1, side: "customer", body: "Gate is blue", created_at: now }] }),
      ),
    );
    renderWithQuery(<OrderChatPage orderId={12} />);
    expect(await screen.findByText("Gate is blue")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Maria" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Quick replies" })).toBeTruthy();
  });

  it("the Messages tab opens the inbox; tab titles follow", () => {
    const messages = NAV.rider.find((item) => item.label === "Messages")!;
    expect(messages.href).toBe("/rider/messages");
    expect(messages.match).toContain("/rider/support/chat");
    expect(pageTitle("/rider/messages")).toBe("Openow | Messages");
    expect(pageTitle("/rider/messages/12")).toBe("Openow | Chat");
  });
});

describe("UI77 Messages tab icon", () => {
  it("is the chat bubble, not the bike", async () => {
    const { RIDER_ICONS } = await import("@/features/rider/kit/RiderShell");
    const { MessageCircle } = await import("lucide-react");
    expect(RIDER_ICONS["/rider/messages"]).toBe(MessageCircle);
  });
});
