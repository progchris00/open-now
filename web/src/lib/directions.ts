/** R4: route links to the customer's pin in the rider's map app. */
export type MapApp = "google" | "waze" | "apple" | "ask";

export const MAP_APP_KEY = "openow.rider.mapApp";
export const MAP_APPS: { value: MapApp; label: string }[] = [
  { value: "ask", label: "Ask each time" },
  { value: "google", label: "Google Maps" },
  { value: "waze", label: "Waze" },
  { value: "apple", label: "Apple Maps" },
];

export function directionsUrl(app: Exclude<MapApp, "ask">, lat: number, lng: number): string {
  if (app === "waze") return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  if (app === "apple") return `maps://?daddr=${lat},${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function readMapApp(): MapApp {
  if (typeof localStorage === "undefined") return "ask";
  const value = localStorage.getItem(MAP_APP_KEY);
  return MAP_APPS.some((app) => app.value === value) ? (value as MapApp) : "ask";
}

export function saveMapApp(app: MapApp): void {
  localStorage.setItem(MAP_APP_KEY, app);
}
