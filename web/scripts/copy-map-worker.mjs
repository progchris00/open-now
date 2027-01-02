// C1: MapLibre 6 runs its tile work in a module worker it loads from a URL
// next to its own file, which the Next bundle does not keep. Copy the
// self-contained worker into public/ (git-ignored) before dev and build;
// the map driver points MapLibre at it with setWorkerUrl.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/dist/maplibre-gl.css"));
mkdirSync("public/map", { recursive: true });
copyFileSync(join(dist, "maplibre-gl-worker.mjs"), "public/map/maplibre-gl-worker.mjs");
