import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ProductsScreen } from "../ProductsScreen";
import { ShopPhotoCard } from "../ShopPhotoCard";

vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/products" }));

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

const ADOBO = {
  id: 10, name: "Adobo", price: "250.00", section: "", description: "", photo_url: "",
  available: true, discount_eligible: false, options: [],
};
const SHOP = {
  id: 7, name: "Lola's Kitchen", category: "food", area: 1, barangay: "Poblacion",
  street: "Rizal St.", landmark: "", description: "", status: "approved" as const, uses_own_rider: false,
  has_id_photo: true, approval_target_days: 1, photo_url: "",
  senior_pwd_percent: "20.00", senior_pwd_min_percent: "20.00",
  pending_name: "", has_storefront: true, latitude: 11.7, longitude: 122.37, status_reason: "",
};

function photo() {
  return new File(["jpeg"], "adobo.jpg", { type: "image/jpeg" });
}

describe("Product photo (M3)", () => {
  it("previews the photo before saving, then uploads it with the product", async () => {
    const uploads: number[] = [];
    server.use(
      http.get(`${API}/api/merchant/products`, () => HttpResponse.json([ADOBO])),
      http.patch(`${API}/api/merchant/products/10`, () => HttpResponse.json(ADOBO)),
      http.post(`${API}/api/merchant/products/10/photo`, () => {
        uploads.push(10);
        return HttpResponse.json({ ...ADOBO, photo_url: "/media/product-photos/a.jpg" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ProductsScreen />);

    await user.click(await screen.findByRole("button", { name: /^Adobo/ }));
    await user.upload(screen.getByLabelText("Photo"), photo());

    expect(screen.getByRole("img", { name: "Photo preview" }).getAttribute("src")).toContain("blob:preview");
    expect(uploads).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(uploads).toEqual([10]));
  });

  it("removes the photo", async () => {
    const removed: number[] = [];
    const withPhoto = { ...ADOBO, photo_url: "/media/product-photos/a.jpg" };
    server.use(
      http.get(`${API}/api/merchant/products`, () => HttpResponse.json([withPhoto])),
      http.patch(`${API}/api/merchant/products/10`, () => HttpResponse.json(withPhoto)),
      http.delete(`${API}/api/merchant/products/10/photo`, () => {
        removed.push(10);
        return HttpResponse.json(ADOBO);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ProductsScreen />);

    await user.click(await screen.findByRole("button", { name: /^Adobo/ }));
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(removed).toEqual([10]));
  });
});

describe("Shop photo (M3)", () => {
  it("previews and uploads the shop photo", async () => {
    let uploaded = false;
    server.use(
      http.post(`${API}/api/merchant/shop/photo`, () => {
        uploaded = true;
        return HttpResponse.json({ ...SHOP, photo_url: "/media/shop-photos/s.jpg" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ShopPhotoCard shop={SHOP} />);

    await user.upload(screen.getByLabelText("Shop photo"), photo());
    expect(screen.getByRole("img", { name: "Photo preview" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save photo" }));

    await vi.waitFor(() => expect(uploaded).toBe(true));
  });
});

describe("Photo on customer pages (M3)", () => {
  it("shows the photo when there is one, else the placeholder", async () => {
    const { Photo } = await import("@/components/ui/photo");
    const { render } = await import("@testing-library/react");
    const { rerender } = render(<Photo src="/media/shop-photos/s.jpg" alt="Lola's Kitchen" label="Shop photo" sizes="4rem" />);
    expect(screen.getByRole("img", { name: "Lola's Kitchen" }).getAttribute("src")).toBe("/media/shop-photos/s.jpg");

    rerender(<Photo src="" alt="Lola's Kitchen" label="Shop photo" sizes="4rem" />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("Shop photo")).toBeTruthy();
  });
});
