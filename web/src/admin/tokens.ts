/**
 * UI42-1 "Control room" (was UI4 "Town desk"): the admin console's colours,
 * shared with the rider app (Forest, Sodium, Mist and the night palette). These values are the
 * source of truth; app/globals.css repeats them as --ad-* variables under
 * [data-admin] (a test keeps both in step and checks AA contrast).
 *
 * Amber (Sodium) means money or "a person is needed", and nothing else.
 */
export const ADMIN_TOKENS = {
  light: {
    bg: "#f3f5f2",
    surface: "#ffffff",
    raised: "#f8faf7",
    ink: "#14231c",
    muted: "#4a5a52",
    line: "#dde3de",
    field: "#7a8781",
    green: "#145f3e",
    "green-soft": "#dcefe4",
    amber: "#e8a33d",
    "amber-ink": "#6b4300",
    "amber-soft": "#fcf0db",
    red: "#b3261e",
    "red-soft": "#f9e3e1",
    blue: "#1f5fbf",
    "blue-soft": "#e1eaf8",
    focus: "#1f5fbf",
    "on-fill": "#ffffff",
    // UI43-1: the control bar (forest-black ink) and the text on it.
    bar: "#10201a",
    "bar-ink": "#f1f5f2",
    "bar-muted": "#a9bcb2",
  },
  dark: {
    bg: "#0f1714",
    surface: "#17211c",
    raised: "#1d2923",
    ink: "#e6eee9",
    muted: "#a3b3aa",
    line: "#2a3731",
    field: "#76877e",
    green: "#4cc38a",
    "green-soft": "#173a2a",
    amber: "#e8a33d",
    "amber-ink": "#f0b85a",
    "amber-soft": "#3a2e12",
    red: "#f2847c",
    "red-soft": "#3d1f1c",
    blue: "#7fa8f0",
    "blue-soft": "#1c2a40",
    focus: "#7fa8f0",
    "on-fill": "#0f1714",
    bar: "#0a1410",
    "bar-ink": "#e6eee9",
    "bar-muted": "#93a69c",
  },
} as const;

export type AdminToken = keyof typeof ADMIN_TOKENS.light;

/** Pairs that must reach AA: [text, background, minimum ratio]. */
export const CONTRAST_PAIRS: [AdminToken, AdminToken, number][] = [
  ["ink", "bg", 4.5],
  ["ink", "surface", 4.5],
  ["muted", "bg", 4.5],
  ["muted", "surface", 4.5],
  ["green", "surface", 4.5],
  ["on-fill", "green", 4.5],
  ["on-fill", "red", 4.5],
  ["red", "surface", 4.5],
  ["red", "red-soft", 4.5],
  ["amber-ink", "surface", 4.5],
  ["amber-ink", "amber-soft", 4.5],
  ["blue", "surface", 4.5],
  ["blue", "blue-soft", 4.5],
  ["green", "green-soft", 4.5],
  ["field", "surface", 3],
  ["focus", "surface", 3],
  ["amber", "surface", 1.8],
];

function channel(hex: string, index: number): number {
  const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
