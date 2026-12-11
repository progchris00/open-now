/**
 * UI16-3: a shop on the areas map: its uploaded photo as a small round logo,
 * or a store icon in its state colour (green open now, grey closed, amber no
 * answer yet). A broken photo falls back to the icon. Built as plain DOM so
 * MapLibre can use it as a marker.
 */
import type { MapPoint } from "./MapPin";

export type MapShop = { id: number; name: string; at: MapPoint; photo: string | null; state: "open" | "closed" | "silent" };

const WORDS: Record<MapShop["state"], string> = { open: "open now", closed: "closed", silent: "no answer yet" };
const RING: Record<MapShop["state"], string> = { open: "#1f7a4d", closed: "#6b7280", silent: "#c58a12" };
const STORE =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg>';

function iconInto(el: HTMLElement, state: MapShop["state"]) {
  el.innerHTML = STORE;
  el.style.color = "#fff";
  el.style.background = RING[state];
}

export function shopMarkerElement(shop: MapShop): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.dataset.state = shop.state;
  el.setAttribute("aria-label", `${shop.name}, ${WORDS[shop.state]}`);
  el.title = `${shop.name} · ${WORDS[shop.state]}`;
  // Marker styles are set on the element (MapLibre owns its positioning).
  Object.assign(el.style, {
    width: "34px",
    height: "34px",
    borderRadius: "9999px",
    border: `3px solid ${RING[shop.state]}`,
    background: "#fff",
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    padding: "0",
    cursor: "pointer",
    boxShadow: "0 1px 4px rgba(0,0,0,.35)",
  } satisfies Partial<CSSStyleDeclaration>);
  if (shop.photo) {
    const img = document.createElement("img");
    img.src = shop.photo;
    img.alt = "";
    img.loading = "lazy";
    Object.assign(img.style, { width: "100%", height: "100%", objectFit: "cover" });
    img.addEventListener("error", () => iconInto(el, shop.state));
    el.append(img);
  } else {
    iconInto(el, shop.state);
  }
  return el;
}

export function clusterElement(count: number): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", `${count} shops here, zoom in`);
  el.textContent = String(count);
  Object.assign(el.style, {
    minWidth: "34px",
    height: "34px",
    padding: "0 8px",
    borderRadius: "9999px",
    border: "3px solid #fff",
    background: "#1f7a4d",
    color: "#fff",
    font: "700 13px/1 system-ui, sans-serif",
    cursor: "pointer",
    boxShadow: "0 1px 4px rgba(0,0,0,.35)",
  } satisfies Partial<CSSStyleDeclaration>);
  return el;
}
