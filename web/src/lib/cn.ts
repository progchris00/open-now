import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * UI3-3: the type roles (text-display, text-title, text-heading, text-label)
 * are font sizes. Without this, tailwind-merge reads them as text colours
 * and drops them when a colour such as text-muted follows.
 * UI41: the same for the rider's readout and hero sizes and sodium colours.
 */
const twMerge = extendTailwindMerge({
  // UI41: readout and hero are rider sizes; sodium tones are colours.
  extend: {
    theme: {
      text: ["display", "title", "heading", "label", "readout", "hero"],
      color: ["sodium", "sodium-soft", "sodium-ink", "on-sodium"],
    },
  },
});

/** Join class names; later Tailwind utilities win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
