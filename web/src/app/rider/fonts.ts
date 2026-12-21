/**
 * UI41: the rider app's one typeface, self-hosted by next/font (no browser
 * request goes to Google). Plus Jakarta Sans: open shapes that read in
 * glare, and tabular figures for money.
 */
import { Plus_Jakarta_Sans } from "next/font/google";

export const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
  variable: "--font-rider",
});

export const riderFontClass = jakarta.variable;
