import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

/** Peso amounts in tabular figures, so columns line up. Never added up here. */
export function Money({ value, className }: { value: string | number | null | undefined; className?: string }) {
  if (value === null || value === undefined || value === "") {
    return <span className={cn("ad-num text-ad-muted", className)}>–</span>;
  }
  const negative = Number(value) < 0;
  return (
    <span className={cn("ad-num whitespace-nowrap", negative && "text-ad-red", className)}>
      {formatPeso(value)}
    </span>
  );
}
