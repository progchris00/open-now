import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { ConfirmProvider } from "@/components/ui/confirm";
import { server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { StaffPanel } from "../StaffPanel";

describe("StaffPanel (A6)", () => {
  it("lists staff and adds one after confirming", async () => {
    const user = userEvent.setup();
    let sent: unknown = null;
    server.use(
      http.get("*/api/admin/shops/1/staff", () =>
        HttpResponse.json([
          { id: 1, name: "Owner", mobile: "+639170000000", role: "owner", active: true, created_at: "" },
        ]),
      ),
      http.post("*/api/admin/shops/1/staff", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(
          { id: 2, name: "Ana", mobile: "+639171112222", role: "staff", active: true, created_at: "" },
          { status: 201 },
        );
      }),
    );
    renderWithQuery(
      <ConfirmProvider>
        <StaffPanel shopId={1} shopName="Shop 1" />
      </ConfirmProvider>,
    );

    expect(await screen.findByText("Owner")).toBeTruthy();
    await user.type(screen.getByLabelText("Staff mobile number"), "09171112222");
    await user.type(screen.getByLabelText("Staff name"), "Ana");
    await user.click(screen.getByRole("button", { name: "Add staff" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Add Ana to Shop 1?" });
    await user.click(within(dialog).getByRole("button", { name: "Add staff" }));
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toEqual({ mobile: "09171112222", name: "Ana", role: "staff" });
  });
});
