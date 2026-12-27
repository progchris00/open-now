"use client";

/**
 * UI47-2: a thin bar along the top while the console loads or saves. It waits
 * 250 ms, so quick loads never flash it; it is decorative (pages keep their
 * own loading words), and reduced motion holds it still.
 */
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";

const DELAY = 250;

export function TopProgress() {
  const working = useIsFetching() + useIsMutating() > 0;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!working) {
      const off = window.setTimeout(() => setShown(false), 0);
      return () => window.clearTimeout(off);
    }
    const on = window.setTimeout(() => setShown(true), DELAY);
    return () => window.clearTimeout(on);
  }, [working]);
  if (!shown) return null;
  return (
    <div data-top-progress aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-ad-green/15">
      <span className="ad-progress block h-full w-1/3 rounded-full bg-ad-green" />
    </div>
  );
}
