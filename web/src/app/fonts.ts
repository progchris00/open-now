/**
 * UI81: Openow's two typefaces, self-hosted by next/font (no browser request
 * goes to Google). Inter for text, labels and numbers; Poppins for headings.
 */
import { Inter, Poppins } from "next/font/google";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-body" });

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
  variable: "--font-display",
});

/** Put on <html> so every area, portal and modal gets both. */
export const fontVariables = `${inter.variable} ${poppins.variable}`;
