/**
 * UI98: Openow's two typefaces, self-hosted by next/font (no browser request
 * goes to Google). Figtree for text, labels and numbers (warm, very readable
 * on phones); Instrument Sans for headings (crisp and editorial at bold
 * weights). They replace Inter and Poppins (UI81), which read as two products.
 */
import { Figtree, Instrument_Sans } from "next/font/google";

const figtree = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-body" });

const instrument = Instrument_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-display",
});

/** Put on <html> so every area, portal and modal gets both. */
export const fontVariables = `${figtree.variable} ${instrument.variable}`;
