import type { Metadata, Viewport } from "next";

import "./globals.css";
import { Hydrated } from "@/components/Hydrated";
import { PageTitle } from "@/components/PageTitle";

import { fontVariables } from "./fonts";
import { Providers } from "./providers";

export const metadata: Metadata = {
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
    <html lang="en" className={fontVariables}>
      <body>
        <PageTitle />
        <Providers>{children}</Providers>
        <Hydrated />
      </body>
    </html>
  );
}
