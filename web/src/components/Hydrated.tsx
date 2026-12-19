"use client";

/**
 * UI10-9: marks <html data-hydrated="true"> once React has taken over the
 * page, so end-to-end tests never click before buttons work. Invisible.
 */
import { useEffect } from "react";

export function Hydrated() {
  useEffect(() => {
    document.documentElement.setAttribute("data-hydrated", "true");
  }, []);
  return null;
}
