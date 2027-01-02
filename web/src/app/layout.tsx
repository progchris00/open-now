import type { Metadata, Viewport } from "next";

import "./globals.css";
import { Hydrated } from "@/components/Hydrated";
import { PageTitle } from "@/components/PageTitle";

import { fontVariables } from "./fonts";
import { Providers } from "./providers";
import { getLocale, messagesFor } from "@/i18n/server";

export const metadata: Metadata = {
  description: "Order from local shops and pay cash on delivery.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // I18N-1: English or Tagalog (the cookie, else the browser); only that dictionary is sent.
  const locale = await getLocale();
  return (
    <html lang={locale} className={fontVariables}>
      <body>
        <PageTitle />
        <Providers locale={locale} messages={messagesFor(locale)}>
          {children}
        </Providers>
        <Hydrated />
      </body>
    </html>
  );
}
