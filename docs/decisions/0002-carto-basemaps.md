# 0002 CARTO basemaps for the checkout map

- **Status:** accepted (1 December 2026)
- **Task:** C1 (customer pin picker)

## Context

The map used MapLibre with a Protomaps PMTiles source on R2. No tiles were
ever uploaded, so every map showed "Map tiles are not configured" and
customers could not place a delivery pin. The team has a CARTO key.

## Decision

- Use **CARTO Voyager** basemaps through **MapLibre** (already a
  dependency): the vector style `NEXT_PUBLIC_MAP_STYLE_URL` first, and the
  raster tiles `NEXT_PUBLIC_MAP_RASTER_URL` when the style is not set or
  fails to load.
- The URLs carry the CARTO key, so **their values live only in `.env`**
  (never in the repository). The names are in `.env.example`,
  `web/Dockerfile` and both compose files. They are `NEXT_PUBLIC_*`, so they
  are built into the web bundle: rebuild the web image after changing them.
- Attribution "© CARTO, © OpenStreetMap contributors" is always shown.
- Without either URL the map says *Map unavailable – use the address and
  landmark*; ordering still works, because the pin is optional.
- `pmtiles` is removed from the web dependencies. `infra/maps/` stays for
  a possible self-hosted fallback but is not used.

## Consequences

- Map tiles come from CARTO's CDN under the terms of the key's plan; usage
  should be watched as orders grow.
- The CARTO key is visible to browsers (as any basemap key is); restrict it
  to the site's domains in the CARTO dashboard.
- The quote returns the shop location, the pin's distance from the shop and
  `far` (beyond the `delivery_max_km` admin setting) for the pin picker.
