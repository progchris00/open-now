# 0004 – One image pipeline and its sizes (G1)

**Decision.** Every uploaded image goes through `backend/core/images.py`: opened
with Pillow (it must really be an image; pixel bombs are refused), turned upright,
**stripped of all metadata (GPS)**, resized and re-encoded. If it is still over its
target, the quality (down to 60) and then the size are lowered; if it still can't
fit it is refused. The browser compresses first (`web/src/lib/compress-image.ts`)
to save mobile data, but the server never trusts that step.

| Profile | Used for | Longest side | Format | Stored size |
|---|---|---|---|---|
| photo | product, shop cover | 1200 px | WebP q80 | ≤ 200 KB |
| document | owner ID, permits, rider license, Senior/PWD ID | 1600 px | JPEG q82 | ≤ 350 KB |
| selfie | rider selfie | 800 px | JPEG q80 | ≤ 120 KB |
| proof | pickup photo, payment screenshot | 1280 px | JPEG q75 | ≤ 250 KB |
| qr | shop payment QR | 1000 px | PNG, grayscale, lossless | ≤ 150 KB |

The targets are engineering constants (not admin settings); the existing
`*_max_mb` settings stay as the largest **raw** upload accepted. Caddy refuses
request bodies over 12 MB.

**Retention.** Pickup photos are deleted after `proof_photo_keep_days` (90) unless
the order has an open complaint. `manage.py compress_images [--dry-run]` compresses
files stored before this change.
