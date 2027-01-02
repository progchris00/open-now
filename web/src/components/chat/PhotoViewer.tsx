"use client";

/**
 * UI39-5: a chat photo as a thumbnail that opens full screen. The viewer is
 * a modal on a dark backdrop: focus goes to Close, Escape or a tap on the
 * backdrop closes it, the page behind doesn't scroll, and focus returns to
 * the thumbnail. Pinch-zoom works natively on phones.
 */
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function ChatPhoto({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  const thumb = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      // Close is the only control, so Tab stays on it.
      if (event.key === "Tab") {
        event.preventDefault();
        close.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const opener = thumb.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
      opener?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={thumb}
        type="button"
        aria-label={`Open ${alt.charAt(0).toLowerCase()}${alt.slice(1)}`}
        onClick={() => setOpen(true)}
        className="block overflow-hidden rounded-[18px] focus-visible:ring-2 focus-visible:ring-brand"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- private, signed-in photo */}
        <img src={src} alt={alt} loading="lazy" className="max-h-72 w-auto max-w-full object-cover" />
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={(event) => event.target === event.currentTarget && setOpen(false)}
            className="fixed inset-0 z-[100] grid place-items-center bg-black/90 p-4 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <button
              ref={close}
              type="button"
              aria-label="Close photo"
              onClick={() => setOpen(false)}
              className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white"
            >
              <X aria-hidden="true" className="size-6" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element -- private, signed-in photo */}
            <img src={src} alt="" className="max-h-full max-w-full touch-pinch-zoom object-contain" />
          </div>,
          document.body,
        )}
    </>
  );
}
