import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { MessageButton, QUICK_REPLIES } from "../RiderChat";

type Row = { id: number; side: "rider" | "customer"; body: string; created_at: string; read_at: string | null };

let rows: Row[];
let open: boolean;
let sent: string[];
let reads: string[];
let failNext: boolean;

function thread(unread: number) {
  return { order_id: 41, open, rider_name: "Juan", shop_name: "Kape Kalibo", unread, messages: rows };
}

beforeEach(() => {
  rows = [{ id: 1, side: "customer", body: "Blue gate", created_at: "2026-12-21T10:00:00+08:00", read_at: null }];
  open = true;
  sent = [];
  reads = [];
  failNext = false;
  server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider" })));
  for (const [base, side] of [
    [`${API}/api/rider/orders/41/chat`, "rider"],
    [`${API}/api/orders/41/rider-chat`, "customer"],
  ] as const) {
    server.use(
      http.get(base, () => HttpResponse.json(thread(rows.filter((r) => r.side !== side && !r.read_at).length))),
      http.post(base, async ({ request }) => {
        const { body } = (await request.json()) as { body: string };
        if (failNext) {
          failNext = false;
          return HttpResponse.error();
        }
        if (!open) return HttpResponse.json({ code: "chat_closed", detail: "This chat is closed." }, { status: 409 });
        sent.push(body);
        const row: Row = { id: rows.length + 1, side, body, created_at: "2026-12-21T10:01:00+08:00", read_at: null };
        rows.push(row);
        return HttpResponse.json(row, { status: 201 });
      }),
      http.post(`${base}/read`, () => {
        reads.push(side);
        rows = rows.map((r) => (r.side !== side ? { ...r, read_at: "2026-12-21T10:02:00+08:00" } : r));
        return new HttpResponse(null, { status: 204 });
      }),
    );
  }
});

describe("rider chat, rider side (UI44-3)", () => {
  it("a Message button with the unread count; opening reads them and shows the thread", async () => {
    const user = userEvent.setup();
    renderWithQuery(<MessageButton side="rider" orderId={41} name="Ana" unread={1} />);
    const button = screen.getByRole("button", { name: "Message Ana, 1 unread" });
    await user.click(button);
    const sheet = await screen.findByRole("dialog", { name: "Chat with Ana" });
    expect(await within(sheet).findByText("Blue gate")).toBeTruthy();
    await vi_wait(() => expect(reads).toEqual(["rider"]));
  });

  it("quick replies come first and send with one tap; typing waits behind a button", async () => {
    const user = userEvent.setup();
    renderWithQuery(<MessageButton side="rider" orderId={41} name="Ana" unread={0} />);
    await user.click(screen.getByRole("button", { name: "Message Ana" }));
    const sheet = await screen.findByRole("dialog", { name: "Chat with Ana" });
    const quick = within(sheet).getByRole("group", { name: "Quick replies" });
    expect(within(quick).getAllByRole("button").map((b) => b.textContent)).toEqual(QUICK_REPLIES);
    expect(within(sheet).queryByRole("textbox")).toBeNull();
    await user.click(within(quick).getByRole("button", { name: "I'm here" }));
    await vi_wait(() => expect(sent).toEqual(["I'm here"]));
    expect(await within(await within(sheet).findByRole("list", { name: "Messages" })).findByText("I'm here")).toBeTruthy();
    await user.click(within(sheet).getByRole("button", { name: "Type a message" }));
    const box = within(sheet).getByRole("textbox", { name: "Message" });
    expect(box.getAttribute("placeholder")).toBe("Pull over to type");
  });

  it("a failed send keeps the words and offers to try again", async () => {
    const user = userEvent.setup();
    renderWithQuery(<MessageButton side="rider" orderId={41} name="Ana" unread={0} />);
    await user.click(screen.getByRole("button", { name: "Message Ana" }));
    const sheet = await screen.findByRole("dialog", { name: "Chat with Ana" });
    await user.click(within(sheet).getByRole("button", { name: "Type a message" }));
    failNext = true;
    await user.type(within(sheet).getByRole("textbox", { name: "Message" }), "Gate locked?");
    await user.click(within(sheet).getByRole("button", { name: "Send" }));
    expect(await within(sheet).findByText("Not sent. Tap Send to try again.")).toBeTruthy();
    expect((within(sheet).getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement).value).toBe("Gate locked?");
  });
});

describe("rider chat, customer side (UI44-3)", () => {
  it("Message your rider: free typing, no quick replies; a closed chat says so and hides the box", async () => {
    const user = userEvent.setup();
    renderWithQuery(<MessageButton side="customer" orderId={41} name="Juan" unread={0} />);
    await user.click(screen.getByRole("button", { name: "Message your rider" }));
    const sheet = await screen.findByRole("dialog", { name: "Chat with Juan" });
    expect(within(sheet).queryByRole("group", { name: "Quick replies" })).toBeNull();
    await user.type(within(sheet).getByRole("textbox", { name: "Message" }), "Coming out");
    await user.click(within(sheet).getByRole("button", { name: "Send" }));
    await vi_wait(() => expect(sent).toEqual(["Coming out"]));
  });

  it("closed: read-only with a note", async () => {
    open = false;
    const user = userEvent.setup();
    renderWithQuery(<MessageButton side="customer" orderId={41} name="Juan" unread={0} />);
    await user.click(screen.getByRole("button", { name: "Message your rider" }));
    const sheet = await screen.findByRole("dialog", { name: "Chat with Juan" });
    expect(await within(sheet).findByText("This chat closed when the order ended.")).toBeTruthy();
    expect(within(sheet).queryByRole("textbox")).toBeNull();
  });
});

async function vi_wait(check: () => void) {
  const { vi } = await import("vitest");
  await vi.waitFor(check);
}
