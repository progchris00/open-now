import { cn } from "@/lib/cn";

type PlaceholderProps = { label: string; className?: string };

/**
 * A grey block standing in for content the final design will supply
 * (a photo, a map, an illustration), as in the sample layout skeletons.
 */
export function Placeholder({ label, className }: PlaceholderProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid min-h-24 place-items-center rounded-control bg-placeholder p-3 text-center text-sm text-muted",
        className,
      )}
    >
      {label}
    </div>
  );
}
