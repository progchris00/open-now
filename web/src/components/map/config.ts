/**
 * Map tiles (C1, ADR 0002): the CARTO Voyager vector style, with raster
 * tiles as the fallback. The values (with the CARTO key) live only in .env;
 * NEXT_PUBLIC_* values are built into the web bundle.
 */
export type MapConfig = { styleUrl: string; rasterUrl: string };

export function mapConfig(): MapConfig {
  return {
    styleUrl: process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim() ?? "",
    rasterUrl: process.env.NEXT_PUBLIC_MAP_RASTER_URL?.trim() ?? "",
  };
}
