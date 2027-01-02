"use client";

/**
 * UI18-3: add one photo to a message (camera or gallery), with a preview and
 * a remove button. JPEG, PNG or WebP; the browser shrinks it before sending
 * and the server checks it again.
 */
import { ImagePlus, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

import { cn } from "@/lib/cn";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 20 * 1024 * 1024;

export function photoProblem(file: File): string | null {
  if (!TYPES.includes(file.type)) return "Choose a JPEG, PNG or WebP photo.";
  if (file.size > MAX_BYTES) return "That photo is too large.";
  return null;
}

export function AttachButton({ onPick, onError, disabled, className }: { onPick: (file: File) => void; onError: (message: string) => void; disabled?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          const problem = photoProblem(file);
          if (problem) onError(problem);
          else onPick(file);
        }}
      />
      <button type="button" aria-label="Add a photo" disabled={disabled} onClick={() => input.current?.click()} className={cn("grid size-10 shrink-0 place-items-center rounded-full disabled:opacity-40", className)}>
        <ImagePlus aria-hidden="true" className="size-5" />
      </button>
    </>
  );
}

export function PhotoPreview({ file, onRemove, className }: { file: File; onRemove: () => void; className?: string }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className={cn("relative inline-block", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
      <img src={url} alt={`Photo to send: ${file.name}`} className="h-20 w-20 rounded-lg object-cover" />
      <button type="button" aria-label="Remove the photo" onClick={onRemove} className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-black/70 text-white">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
