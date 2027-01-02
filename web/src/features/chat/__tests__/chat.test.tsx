import { act, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FAST_MS, useChatThread } from "@/api/chat";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ChatPanel } from "../ChatPanel";
import { ShopInbox } from "../ShopInbox";

vi.mock("@/features/support/InquiriesInbox", () => ({ InquiriesInbox: () => null }));

function message(id: number, side = "shop", body = `m${id}`) {
  return { id, side, body, created_at: "2026-12-06T00:00:00Z", read_at: null, sender_name: side === "shop" ? "Lola's" : "Ana" };
}

afterEach(() => vi.useRealTimers());

describe("useChatThread (L1)", () => {
  it("polls with ?after= and adds only new messages", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const afters: (string | null)[] = [];
    let batch = [message(1), message(2)];
    server.use(
      http.get(`${API}/api/chat/conversations/9/messages`, ({ request }) => {
        afters.push(new URL(request.url).searchParams.get("after"));
        const body = { conversation: {}, messages: batch, can_write: true, blocked: false };
        batch = [];
        return HttpResponse.json(body);
      }),
    );
    const { result } = renderHook(() => useChatThread(9));
    await vi.waitFor(() => expect(result.current.messages).toHaveLength(2));
    batch = [message(3)];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FAST_MS + 10);
    });
    await vi.waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual([1, 2, 3]));
    expect(afters.slice(0, 2)).toEqual([null, "2"]);
  });
});

describe("ChatPanel (L1)", () => {
  it("sends a message and shows the banner; links are plain text", async () => {
    let sent: unknown = null;
    server.use(
      http.get(`${API}/api/chat/conversations/9/messages`, () =>
        HttpResponse.json({
          conversation: {},
          messages: [message(1, "shop", "See https://pay.example")],
          can_write: true,
          blocked: false,
        }),
      ),
      http.post(`${API}/api/chat/conversations/9/read`, () => HttpResponse.json({ read: 1 })),
      http.post(`${API}/api/chat/conversations/9/messages`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(message(2, "customer", "Salamat"), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ChatPanel conversationId={9} side="customer" title="Lola's" />);
    expect(screen.getByRole("note").textContent).toMatch(/Never pay outside the QR/);
    expect(await screen.findByText("See https://pay.example")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    await user.type(screen.getByLabelText("Message"), "Salamat");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(sent).toEqual({ body: "Salamat" }));
    expect(await screen.findByText("Salamat")).toBeTruthy();
  });

  it("is read-only when blocked", async () => {
    server.use(
      http.get(`${API}/api/chat/conversations/9/messages`, () =>
        HttpResponse.json({ conversation: {}, messages: [], can_write: false, blocked: true }),
      ),
    );
    renderWithQuery(<ChatPanel conversationId={9} side="customer" title="Lola's" />);
    expect(await screen.findByText("This shop is not taking your messages.")).toBeTruthy();
    expect(screen.queryByLabelText("Message")).toBeNull();
  });
});

describe("ShopInbox (L1)", () => {
  it("shows unread badges", async () => {
    server.use(
      http.get(`${API}/api/merchant/chat`, () =>
        HttpResponse.json([
          { id: 9, shop_id: 1, shop_name: "Lola's", customer_name: "Ana", order_id: null, status: "open", last_message_at: null, unread: 2 },
        ]),
      ),
    );
    renderWithQuery(<ShopInbox />);
    expect(await screen.findByLabelText("2 unread")).toBeTruthy();
  });
});
