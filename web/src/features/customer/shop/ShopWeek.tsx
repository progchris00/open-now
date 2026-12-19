"use client";

/** M7: the shop's week on its page, today highlighted, with closures. */
import { cn } from "@/lib/cn";
import { DAY_NAMES, manilaNow, nextChange, rangesOf, to12h, type WeekDay } from "@/lib/week";

export function ShopWeek({ week, closures }: { week: WeekDay[]; closures: string[] }) {
  const { weekday, time } = manilaNow();
  const change = nextChange(week, weekday, time);
  return (
    <details className="rounded-card border border-line bg-surface p-3">
      <summary className="cursor-pointer font-bold">
        Store hours{change ? ` · ${change}` : ""}
      </summary>
      <ul className="mt-2 grid gap-1" aria-label="Store hours this week">
        {week.map((row) => {
          const ranges = rangesOf(row);
          return (
            <li
              key={row.day}
              aria-current={row.day === weekday ? "date" : undefined}
              className={cn(
                "flex justify-between gap-2",
                row.day === weekday && "font-bold text-brand",
              )}
            >
              <span>{DAY_NAMES[row.day]}</span>
              <span>
                {ranges.length === 0
                  ? "Closed"
                  : ranges.map(([a, b]) => `${to12h(a)}–${to12h(b)}`).join(", ")}
              </span>
            </li>
          );
        })}
      </ul>
      {closures.length > 0 && (
        <p className="mt-2 text-sm text-warning">
          Closed on{" "}
          {closures
            .map((day) =>
              new Date(`${day}T00:00:00+08:00`).toLocaleDateString("en-PH", {
                month: "short",
                day: "numeric",
                timeZone: "Asia/Manila",
              }),
            )
            .join(", ")}
        </p>
      )}
    </details>
  );
}
