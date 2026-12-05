"use client";

/**
 * A1: the authenticator setup link as a QR code, made on this page with the
 * qrcode package (SVG). The secret never goes to an outside service.
 */
import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function AuthenticatorQr({ url }: { url: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((markup) => live && setSvg(markup))
      .catch(() => live && setSvg(null));
    return () => {
      live = false;
    };
  }, [url]);

  if (!svg) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local data URL
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt="QR code for your authenticator app"
      className="size-44 rounded-control bg-white p-2"
    />
  );
}
