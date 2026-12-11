/**
 * UI16-7: the map library (MapLibre, about 1 MB) loads only when a map
 * actually mounts, not with the page. Each lazy driver returns a handle at
 * once, loads the real driver in the background, and replays the calls made
 * meanwhile, in order. If loading fails, the map shows its usual error.
 */
import type { AreasDriver, AreasHandle } from "./AreasMap";
import type { MapDriver, MapHandle } from "./MapPin";
import type { PinsDriver, PinsHandle } from "./TaskMap";

type Loader = () => Promise<typeof import("./maplibre-driver")>;
const load: Loader = () => import("./maplibre-driver");

/** Calls made before the real handle exists wait in order, then run. */
function deferred<H extends { destroy: () => void }>(start: (real: (handle: H) => void, fail: () => void) => void) {
  let real: H | null = null;
  let destroyed = false;
  const waiting: ((handle: H) => void)[] = [];
  start(
    (handle) => {
      if (destroyed) return handle.destroy();
      real = handle;
      waiting.splice(0).forEach((call) => call(handle));
    },
    () => undefined,
  );
  const call = (fn: (handle: H) => void) => (real ? fn(real) : void waiting.push(fn));
  const destroy = () => {
    destroyed = true;
    real?.destroy();
  };
  return { call, destroy };
}

export function lazyAreasDriver(loader: Loader = load): AreasDriver {
  return {
    mount(options) {
      const { call, destroy } = deferred<AreasHandle>((done) => {
        loader()
          .then((m) => done(m.mapLibreAreasDriver.mount(options)))
          .catch(() => options.onError("The map could not load."));
      });
      return {
        update: (circles, selected) => call((h) => h.update(circles, selected)),
        spots: (spots) => call((h) => h.spots?.(spots)),
        shops: (shops) => call((h) => h.shops?.(shops)),
        focus: (ids) => call((h) => h.focus?.(ids)),
        destroy,
      };
    },
  };
}

export function lazyMapDriver(loader: Loader = load): MapDriver {
  return {
    mount(options) {
      const { call, destroy } = deferred<MapHandle>((done) => {
        loader()
          .then((m) => done(m.mapLibreDriver.mount(options)))
          .catch(() => options.onError?.("The map could not load."));
      });
      return { setPin: (point) => call((h) => h.setPin(point)), destroy };
    },
  };
}

export function lazyPinsDriver(loader: Loader = load): PinsDriver {
  return {
    mount(options) {
      const { call, destroy } = deferred<PinsHandle>((done) => {
        loader()
          .then((m) => done(m.mapLibrePinsDriver.mount(options)))
          .catch(() => options.onError?.("The map could not load."));
      });
      return {
        show: (route, rider) => call((h) => h.show?.(route, rider)),
        recenter: () => call((h) => h.recenter?.()),
        destroy,
      };
    },
  };
}
