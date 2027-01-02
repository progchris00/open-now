"use client";

/**
 * A5: private documents (IDs, permits, pickup photos, QRs) as thumbnails
 * that open large: not cropped, zoom, rotate, previous/next, Escape closes.
 * The images come from authenticated API endpoints (never a public URL);
 * the server audits every open.
 * UI84-9b: `compare` adds "Compare side by side": every document at once,
 * each large with its own caption (a face beside the ID that carries it).
 */
import { useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { Dialog } from "./dialog";
import { useT } from "@/i18n/I18nProvider";

export type ViewedDocument = { src: string; label: string };

const ZOOM = ["scale-100", "scale-150", "scale-200"] as const;
const TURN = ["rotate-0", "rotate-90", "rotate-180", "rotate-270"] as const;

type DocumentViewerProps = {
  documents: ViewedDocument[];
  onOpen?: (index: number) => void;
  thumbClassName?: string;
  compare?: boolean;
};

export function DocumentViewer({ documents, onOpen, thumbClassName, compare }: DocumentViewerProps) {
  const t = useT();
  const [comparing, setComparing] = useState(false);
  const compareButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [zoom, setZoom] = useState(0);
  const [turn, setTurn] = useState(0);

  const show = (index: number | null) => {
    setOpen(index);
    setZoom(0);
    setTurn(0);
  };

  const current = open === null ? null : documents[open];
  return (
    <>
      {documents.map((doc, index) => (
        <button
          key={doc.src}
          type="button"
          aria-label={t("Open {name}", { name: doc.label })}
          onClick={() => {
            show(index);
            onOpen?.(index);
          }}
          className={cn("overflow-hidden rounded-control bg-placeholder", thumbClassName)}
        >
          {/* Private images streamed by the API; next/image cannot optimise them. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={doc.src} alt="" className="h-28 w-full object-cover" />
        </button>
      ))}
      {compare && documents.length > 1 && (
        <Button ref={compareButton} variant="secondary" size="sm" className="col-span-full w-fit" onClick={() => setComparing(true)}>
          {t("Compare side by side")}
        </Button>
      )}
      {comparing && (
        <Dialog
          title={t("Compare documents")}
          onClose={() => {
            setComparing(false);
            compareButton.current?.focus();
          }}
          className="md:max-w-5xl"
        >
          <div className="grid max-h-[75vh] gap-3 overflow-auto md:grid-cols-2">
            {documents.map((doc) => (
              <figure key={doc.src} className="grid content-start gap-2">
                <div className="grid place-items-center rounded-control bg-ink/5 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={doc.src} alt={doc.label} className="max-h-[60vh] w-auto object-contain" />
                </div>
                <figcaption className="text-sm font-semibold">{doc.label}</figcaption>
              </figure>
            ))}
          </div>
        </Dialog>
      )}
      {current && open !== null && (
        <Dialog title={current.label} onClose={() => show(null)} className="md:max-w-3xl">
          <div className="grid gap-3">
            <div className="grid max-h-[65vh] place-items-center overflow-auto rounded-control bg-ink/5 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.src}
                alt={current.label}
                className={cn(
                  "max-h-[60vh] w-auto object-contain transition-transform",
                  ZOOM[zoom],
                  TURN[turn],
                )}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>
                {t("Zoom out")}
              </Button>
              <Button variant="secondary" size="sm" disabled={zoom === ZOOM.length - 1} onClick={() => setZoom(zoom + 1)}>
                {t("Zoom in")}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setTurn((turn + 1) % TURN.length)}>
                {t("Rotate")}
              </Button>
              {documents.length > 1 && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => show((open - 1 + documents.length) % documents.length)}
                  >
                    {t("Previous document")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => show((open + 1) % documents.length)}
                  >
                    {t("Next document")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
