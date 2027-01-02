import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";

import { server } from "./msw";


/**
 * Node 26 defines its own localStorage global, which is unusable without
 * --localstorage-file and hides jsdom's. Give tests a working one.
 */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

try {
  window.localStorage.setItem("__probe", "1");
  window.localStorage.removeItem("__probe");
} catch {
  Object.defineProperty(globalThis, "localStorage", {
    value: memoryStorage(),
    configurable: true,
  });
}


beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => server.close());

// UI5-0: next/font only works inside the Next compiler; tests get the class names.
vi.mock("next/font/google", () => {
  const font = (name: string) => (options: { variable?: string }) => ({
    className: `font-${name}`,
    variable: options.variable ? `var-${options.variable.slice(2)}` : "",
    style: { fontFamily: name },
  });
  return { Inter: font("inter"), Poppins: font("poppins"), Plus_Jakarta_Sans: font("jakarta"), Figtree: font("figtree"), Instrument_Sans: font("instrument") };
});
