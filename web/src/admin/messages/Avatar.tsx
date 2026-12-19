import { cn } from "@/lib/cn";

/** UI19-1: a round avatar: the shop's photo, or the first letter. */
export function Avatar({ name, photo, size = "md" }: { name: string; photo?: string | null; size?: "sm" | "md" | "lg" }) {
  const box = size === "sm" ? "size-8 text-sm" : size === "lg" ? "size-16 text-2xl" : "size-12 text-lg";
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" className={cn("shrink-0 rounded-full object-cover", box)} />;
  }
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-full bg-ad-green-soft font-bold text-ad-green", box)}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
