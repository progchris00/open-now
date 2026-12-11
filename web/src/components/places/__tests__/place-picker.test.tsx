import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { ANDAGAW, KALIBO, pickPlace } from "@/test/places";
import { renderWithQuery } from "@/test/render";

import { PlacePicker } from "../PlacePicker";

beforeEach(() => localStorage.clear());

describe("PlacePicker (UI15-3)", () => {
  it("province, then city, then barangay; gives the code, name and label", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<PlacePicker value={null} onChange={onChange} />);
    expect((screen.getByRole("combobox", { name: "City / Municipality" }) as HTMLSelectElement).disabled).toBe(true);
    await pickPlace(user, "Andagaw");
    expect(onChange).toHaveBeenLastCalledWith({ code: ANDAGAW.code, name: "Andagaw", label: "Andagaw, Kalibo, Aklan" });
  });

  it("a new province clears the city and barangay", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<PlacePicker value={null} onChange={onChange} />);
    await pickPlace(user, "Andagaw");
    await user.selectOptions(screen.getByRole("combobox", { name: "Province" }), "130000000");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect((screen.getByRole("combobox", { name: "City / Municipality" }) as HTMLSelectElement).value).toBe("");
  });

  it("a saved code fills all three boxes", async () => {
    server.use(
      http.get(`${API}/api/places/barangays/:code`, () =>
        HttpResponse.json({ code: ANDAGAW.code, barangay: "Andagaw", city: "Kalibo", city_code: KALIBO.code, province: "Aklan", province_code: "060400000", label: "Andagaw, Kalibo, Aklan" }),
      ),
    );
    renderWithQuery(<PlacePicker value={ANDAGAW.code} onChange={vi.fn()} />);
    const barangay = screen.getByRole("combobox", { name: "Barangay" }) as HTMLSelectElement;
    await vi.waitFor(() => expect(barangay.value).toBe(ANDAGAW.code));
    expect((screen.getByRole("combobox", { name: "Province" }) as HTMLSelectElement).value).toBe("060400000");
  });

  it("remembers the last province on this device", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<PlacePicker value={null} onChange={vi.fn()} />);
    await pickPlace(user, "Poblacion");
    unmount();
    renderWithQuery(<PlacePicker value={null} onChange={vi.fn()} />);
    await vi.waitFor(() => expect((screen.getByRole("combobox", { name: "Province" }) as HTMLSelectElement).value).toBe("060400000"));
  });
});
