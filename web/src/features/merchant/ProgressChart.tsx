"use client";

/** M6: how complete the shop profile is: a ring, a bar and the list (SVG,
 * no chart library; a radius of 15.9155 makes the circumference 100). */
import Link from "next/link";

import { useShopProgress } from "@/api/merchant";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";

export function ProgressChart() {
  const progress = useShopProgress();
  if (progress.isPending) return <LoadingState label="Loading your profile…" />;
  if (progress.isError) {
    return (
      <ErrorState message="Progress could not be loaded." onRetry={() => void progress.refetch()} />
    );
  }
  const { percent, done, total, items } = progress.data;
  return (
    <Card className="grid gap-4" aria-label="Profile progress">
      <div className="flex items-center gap-4">
        <svg
          role="img"
          aria-label={`${percent}% complete`}
          viewBox="0 0 36 36"
          className="size-20 shrink-0 -rotate-90"
        >
          <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="4" className="stroke-line" />
          <circle
            cx="18"
            cy="18"
            r="15.9155"
            fill="none"
            strokeWidth="4"
            strokeDasharray={`${percent} 100`}
            className="stroke-brand"
          />
          <text
            x="18"
            y="18"
            textAnchor="middle"
            dominantBaseline="central"
            transform="rotate(90 18 18)"
            className="fill-ink text-[0.55rem] font-bold"
          >
            {percent}%
          </text>
        </svg>
        <div className="grid flex-1 gap-2">
          <p className="font-bold">
            {done} of {total} done
          </p>
          <svg aria-hidden viewBox="0 0 100 4" preserveAspectRatio="none" className="h-2 w-full">
            <rect width="100" height="4" rx="2" className="fill-line" />
            <rect width={percent} height="4" rx="2" className="fill-brand" />
          </svg>
        </div>
      </div>
      <ul className="grid gap-1">
        {items.map((item) => (
          <li key={item.key} className="flex items-center justify-between gap-2">
            <span>
              <span aria-hidden>{item.done ? "✓" : "○"}</span>{" "}
              <span className={item.done ? "text-muted" : "font-bold"}>{item.label}</span>
              {item.required && !item.done && (
                <span className="text-sm text-danger"> · required</span>
              )}
            </span>
            {!item.done && (
              <Link href={item.link} className="text-sm text-brand underline">
                Fix
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
