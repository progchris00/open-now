/**
 * G1: make a photo smaller in the browser before it is uploaded, so a 6 MB
 * phone photo is not sent over mobile data. The server compresses again
 * (core/images.py) and never trusts this step; if the browser can't read the
 * file (e.g. HEIC on some phones) or the result is bigger, the original is
 * sent and the server decides.
 */
export const IMAGE_PROFILES = {
  photo: { maxSide: 1200, type: "image/jpeg", quality: 0.8 },
  document: { maxSide: 1600, type: "image/jpeg", quality: 0.82 },
  selfie: { maxSide: 800, type: "image/jpeg", quality: 0.8 },
  proof: { maxSide: 1280, type: "image/jpeg", quality: 0.75 },
  // Never lossy: JPEG artefacts can make a QR unscannable.
  qr: { maxSide: 1000, type: "image/png", quality: undefined },
} as const;

export type ImageProfile = keyof typeof IMAGE_PROFILES;

export async function compressImage(file: File, profile: ImageProfile): Promise<File> {
  const spec = IMAGE_PROFILES[profile];
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, spec.maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas") as HTMLCanvasElement;
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, spec.type, spec.quality),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: blob.type || spec.type });
  } catch {
    return file;
  }
}
