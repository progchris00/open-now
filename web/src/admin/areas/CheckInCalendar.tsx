"use client";

/**
 * UI48-2: a shop's check-ins over the last four weeks, laid out Monday to
 * Sunday like a wall calendar. Each day carries a tint, an icon and its
 * name, so the answer never rests on colour alone; days before the shop
 * joined stay blank.
 */
import { CalendarCheck, CalendarClock, CalendarX, CircleHelp, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

export type CalendarDay = { date: string; answer: string | null };

type Look = { words: string; icon: LucideIcon; cell: string; key: string };

const LOOKS: Record<string, Look> = {
  usual: { words: "Usual hours", icon: CalendarCheck, cell: "bg-ad-green-soft text-ad-green", key: "text-ad-green" },
  different: { words: "Different hours", icon: CalendarClock, cell: "bg-ad-blue-soft text-ad-blue", key: "text-ad-blue" },
  closed: { words: "Closed", icon: CalendarX, cell: "bg-ad-raised text-ad-muted", key: "text-ad-muted" },
  none: { words: "No answer", icon: CircleHelp, cell: "bg-ad-amber-soft text-ad-amber-ink", key: "text-ad-amber-ink" },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const named = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export function CheckInCalendar({ days, joinedOn, today }: { days: CalendarDay[]; joinedOn?: string; today?: string }) {
  if (days.length === 0) return null;
  // Pad the first week back to Monday so each column is one weekday.
  const lead = (utc(days[0].date).getUTCDay() + 6) % 7;
  const cells: (CalendarDay | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const joined = days.filter((d) => !joinedOn || d.date >= joinedOn);
  const answered = joined.filter((d) => d.answer).length;
  const closed = joined.filter((d) => d.answer === "closed").length;

  return (
    <div className="grid gap-3">
      <p className="text-sm text-ad-muted">
        <span className="font-semibold text-ad-ink">
          Answered {answered} of {joined.length} days
        </span>
        {closed > 0 && `, closed on ${closed}`}
      </p>
      <table aria-label="Check-ins, last 4 weeks" className="w-full table-fixed border-separate border-spacing-1">
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="pb-1 text-center text-xs font-semibold text-ad-muted">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day, i) => {
                if (!day) return <td key={`pad-${w}-${i}`} />;
                const before = Boolean(joinedOn && day.date < joinedOn);
                const look = LOOKS[day.answer ?? "none"] ?? LOOKS.none;
                const isToday = day.date === today;
                const words = before ? "Not on Openow yet" : look.words;
                const Icon = look.icon;
                return (
                  <td key={day.date} className="p-0">
                    <span
                      role="img"
                      aria-label={`${named.format(utc(day.date))}: ${words}${isToday ? ", today" : ""}`}
                      aria-current={isToday ? "date" : undefined}
                      title={`${named.format(utc(day.date))}: ${words}`}
                      className={cn(
                        "grid aspect-square min-h-9 place-content-center justify-items-center gap-0.5 rounded-lg text-sm font-semibold",
                        before ? "border border-dashed border-ad-line text-ad-muted" : look.cell,
                        isToday && "ring-2 ring-ad-ink ring-offset-2 ring-offset-ad-surface",
                      )}
                    >
                      <span className="ad-num leading-none">{utc(day.date).getUTCDate()}</span>
                      {!before && <Icon aria-hidden="true" className="size-3.5 max-[380px]:hidden" />}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ad-muted">
        {Object.values(LOOKS).map(({ words, icon: Icon, key }) => (
          <li key={words} className="inline-flex items-center gap-1.5">
            <Icon aria-hidden="true" className={cn("size-3.5", key)} />
            {words}
          </li>
        ))}
      </ul>
    </div>
  );
}
