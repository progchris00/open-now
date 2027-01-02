"use client";

/**
 * UI87-7: the rider's picture is their sign-up selfie (their own private
 * photo, same origin); initials when there is none or it fails to load.
 * Decorative: the name is always said next to it or in its button's name.
 */
import { useState } from "react";

import { ownPhotoUrl } from "@/api/rider";
import { cn } from "@/lib/cn";

export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function RiderAvatar({ name, hasSelfie, className }: { name: string; hasSelfie: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = hasSelfie && !failed;
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full", className)}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- the rider's own private photo, never cached
        <img src={ownPhotoUrl("selfie")} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
