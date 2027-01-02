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
  // I18N-1b: Tagalog unless the cookie says English; only that dictionary is sent.
  const locale = await getLocale();
  return (
    <html lang={locale} className={fontVariables}>
      <body>
        <Providers locale={locale} messages={messagesFor(locale)}>
          {/* I18N-2: inside the provider, so the tab name is in the chosen language. */}
          <PageTitle />
          {children}
        </Providers>
        <Hydrated />
      </body>
    </html>
  );
}
