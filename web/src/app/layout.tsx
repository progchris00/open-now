import type { Metadata, Viewport } from "next";

import "./globals.css";
import { Hydrated } from "@/components/Hydrated";

import { Providers } from "./providers";

export const metadata: Metadata = {
  title: { default: "Openow", template: "%s · Openow" },
  description: "Order from local shops and pay cash on delivery.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <Hydrated />
      </body>
    </html>
  );
}
