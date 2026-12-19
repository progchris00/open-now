/**
 * UI4 "Town desk": the admin console's own colours. These values are the
 * source of truth; app/globals.css repeats them as --ad-* variables under
 * [data-admin] (a test keeps both in step and checks AA contrast).
 *
 * Amber means "a person is needed" and is used for nothing else.
 */
export const ADMIN_TOKENS = {
  light: {
    bg: "#f3f5f4",
    surface: "#ffffff",
    raised: "#f8faf9",
    ink: "#1d2622",
    muted: "#56635d",
    line: "#d6ddd9",
    field: "#7a8781",
    green: "#176b46",
    "green-soft": "#ddefe5",
    amber: "#c98a0b",
    "amber-ink": "#7a5300",
    "amber-soft": "#fbf0d6",
    red: "#b3261e",
    "red-soft": "#f9e3e1",
    blue: "#1f5fbf",
    "blue-soft": "#e1eaf8",
    focus: "#1f5fbf",
    "on-fill": "#ffffff",
  },
  dark: {
    bg: "#151a18",
    surface: "#1c2320",
    raised: "#222a27",
    ink: "#e4e9e6",
    muted: "#a3b0aa",
    line: "#2e3834",
    field: "#76847e",
    green: "#4fb88a",
    "green-soft": "#1c3a2d",
    amber: "#e8b547",
    "amber-ink": "#e8b547",
    "amber-soft": "#3a2e12",
    red: "#f2847c",
    "red-soft": "#3d1f1c",
    blue: "#7fa8f0",
    "blue-soft": "#1c2a40",
    focus: "#7fa8f0",
    "on-fill": "#151a18",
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
