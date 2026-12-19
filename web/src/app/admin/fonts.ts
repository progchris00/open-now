/**
 * UI5-0: the admin fonts, self-hosted by next/font (no browser request goes
 * to Google). Inter for body, tables and numbers; Poppins for headings only.
 */
import { Inter, Poppins } from "next/font/google";

export const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-admin-body" });

export const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-admin-heading",
});

export const adminFontClass = `${inter.variable} ${poppins.variable}`;
