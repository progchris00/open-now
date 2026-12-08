"use client";

/** UI4: a frame for the admin's maps, with a legend and a fallback without tiles. */
import type { ReactNode } from "react";

import { mapConfig } from "@/components/map/config";
import { cn } from "@/lib/cn";

type MapFrameProps = {
  label: string;
  legend?: { label: string; className: string }[];
  /** Shown instead of the map when there are no map tiles. */
  fallback: ReactNode;
  className?: string;
  children: ReactNode;
  configured?: boolean;
};

export function MapFrame({ label, legend, fallback, className, children, configured }: MapFrameProps) {
  const { styleUrl, rasterUrl } = mapConfig();
  const hasTiles = configured ?? Boolean(styleUrl || rasterUrl);
  return (
    <figure className={cn("grid gap-2", className)}>
      <div role="region" aria-label={label} className="relative overflow-hidden rounded-xl border border-ad-line bg-ad-raised">
        {hasTiles ? children : <div className="p-4">{fallback}</div>}
      </div>
      {legend && legend.length > 0 && (
        <figcaption className="flex flex-wrap gap-4 text-sm text-ad-muted">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("inline-block size-2.5 rounded-full", item.className)} />
              {item.label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
