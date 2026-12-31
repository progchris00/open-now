import type { Metadata } from "next";
import { CartProvider } from "../features/cart/CartProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "OpenNow",
    template: "%s | OpenNow",
  },
  description: "OpenNow mobile experience",
  openGraph: {
    type: "website",
    siteName: "OpenNow",
    title: "OpenNow",
    description: "OpenNow mobile experience",
  },
  twitter: {
    card: "summary",
    title: "OpenNow",
    description: "OpenNow mobile experience",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
