import Image from "next/image";

import { cn } from "@/lib/cn";

import { Placeholder } from "./placeholder";

type PhotoProps = {
  src?: string | null;
  /** The image's alt text (the shop or product name). */
  alt: string;
  /** The grey placeholder's text when there is no photo. */
  label: string;
  className?: string;
  /** next/image sizes: how wide the photo shows on each screen. */
  sizes: string;
  placeholderClassName?: string;
};

/**
 * A product or shop photo (M3), or the grey placeholder when there is none.
 * Photos are already resized to at most 1200 px by the API and served from
 * /media by Caddy, so next/image does not optimise them again.
 */
export function Photo({ src, alt, label, className, sizes, placeholderClassName }: PhotoProps) {
  if (!src) return <Placeholder label={label} className={cn(className, placeholderClassName)} />;
  return (
    <div className={cn("relative overflow-hidden rounded-control bg-placeholder", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} unoptimized className="object-cover" />
    </div>
  );
}
