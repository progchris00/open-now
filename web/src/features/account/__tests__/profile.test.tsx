import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { pickPlace } from "@/test/places";
import { renderWithQuery } from "@/test/render";

import { AddressesCard, NameForm } from "../ProfileCards";

const ACCOUNT = { id: 1, mobile: "+639171234567", role: "customer", name: "Ana" } as never;

describe("Customer profile (C7)", () => {
  it("saves the name", async () => {
    let body: unknown = null;
    server.use(
      http.patch(`${API}/api/auth/me`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...(ACCOUNT as object), name: "Ana Cruz" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<NameForm account={ACCOUNT} />);
    const input = screen.getByLabelText("Name");
    await user.clear(input);
    await user.type(input, "Ana Cruz");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    await vi.waitFor(() => expect(body).toEqual({ name: "Ana Cruz" }));
  });

  it("lists addresses and adds one", async () => {
    let added: unknown = null;
    server.use(
      http.get(`${API}/api/me/addresses`, () =>
        HttpResponse.json([
          { id: 1, label: "home", barangay: "Poblacion", street: "1 Rizal", landmark: "", is_default: true },
        ]),
      ),
      http.post(`${API}/api/me/addresses`, async ({ request }) => {
        added = await request.json();
        return HttpResponse.json({ id: 2 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AddressesCard />);
    expect(await screen.findByText("Default")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add address" }));
    await pickPlace(user, "Andagaw");
    await user.type(screen.getByLabelText("Street and house number"), "2 Mabini");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    await vi.waitFor(() =>
      expect(added).toMatchObject({ barangay: "Andagaw", place: "060412001", street: "2 Mabini", label: "home" }),
    );
  });
});
