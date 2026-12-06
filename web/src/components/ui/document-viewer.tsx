"use client";

/**
 * A5: private documents (IDs, permits, pickup photos, QRs) as thumbnails
 * that open large: not cropped, zoom, rotate, previous/next, Escape closes.
 * The images come from authenticated API endpoints (never a public URL);
 * the server audits every open.
 */
import { useState } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { Dialog } from "./dialog";

export type ViewedDocument = { src: string; label: string };

const ZOOM = ["scale-100", "scale-150", "scale-200"] as const;
const TURN = ["rotate-0", "rotate-90", "rotate-180", "rotate-270"] as const;

type DocumentViewerProps = {
  documents: ViewedDocument[];
  onOpen?: (index: number) => void;
  thumbClassName?: string;
};

export function DocumentViewer({ documents, onOpen, thumbClassName }: DocumentViewerProps) {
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
          aria-label={`Open ${doc.label}`}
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
                Zoom out
              </Button>
              <Button variant="secondary" size="sm" disabled={zoom === ZOOM.length - 1} onClick={() => setZoom(zoom + 1)}>
                Zoom in
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setTurn((turn + 1) % TURN.length)}>
                Rotate
              </Button>
              {documents.length > 1 && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => show((open - 1 + documents.length) % documents.length)}
                  >
                    Previous document
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => show((open + 1) % documents.length)}
                  >
                    Next document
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
