import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * UI3-3: the type roles (text-display, text-title, text-heading, text-label)
 * are font sizes. Without this, tailwind-merge reads them as text colours
 * and drops them when a colour such as text-muted follows.
 */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["display", "title", "heading", "label"] } },
});

/** Join class names; later Tailwind utilities win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
