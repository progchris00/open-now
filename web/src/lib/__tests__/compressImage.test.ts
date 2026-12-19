import { afterEach, describe, expect, it, vi } from "vitest";

import { compressImage, IMAGE_PROFILES } from "@/lib/compress-image";

function fakeCanvas(blob: Blob | null) {
  const context = { drawImage: vi.fn() };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (done: (b: Blob | null) => void) => done(blob),
  };
  vi.spyOn(document, "createElement").mockImplementation(
    () => canvas as unknown as HTMLElement,
  );
  return { canvas, context };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("compressImage (G1)", () => {
  it("sends a smaller picture scaled to the profile size", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4000, height: 2000, close: vi.fn() })));
    const { canvas } = fakeCanvas(new Blob(["x".repeat(10)], { type: "image/jpeg" }));
    const big = new File(["y".repeat(5000)], "big.jpg", { type: "image/jpeg" });

    const result = await compressImage(big, "photo");

    expect(result.size).toBe(10);
    expect(result.name).toBe("big.jpg");
    expect(canvas.width).toBe(IMAGE_PROFILES.photo.maxSide);
    expect(canvas.height).toBe(IMAGE_PROFILES.photo.maxSide / 2);
  });

  it("keeps the original when compressing makes it bigger", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })));
    fakeCanvas(new Blob(["x".repeat(500)]));
    const small = new File(["y"], "small.png", { type: "image/png" });

    expect(await compressImage(small, "photo")).toBe(small);
  });

  it("keeps the original when the browser cannot read it", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("HEIC"))));
    const odd = new File(["y"], "odd.heic", { type: "image/heic" });

    expect(await compressImage(odd, "document")).toBe(odd);
  });

  it("never re-encodes a QR lossily", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 3000, height: 3000, close: vi.fn() })));
    const toBlob = vi.fn();
    vi.spyOn(document, "createElement").mockImplementation(
      () =>
        ({ width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }), toBlob: (done: (b: Blob) => void, type: string) => { toBlob(type); done(new Blob(["q"])); } }) as unknown as HTMLElement,
    );
    await compressImage(new File(["y".repeat(50)], "qr.png", { type: "image/png" }), "qr");

    expect(toBlob).toHaveBeenCalledWith("image/png");
  });
});
