/**
 * M7: the shop's week as customers read it. Times are Manila local
 * ("HH:MM"); a range whose closing time is earlier runs past midnight.
 */
export type WeekDay = {
  day: number;
  opens: string | null;
  closes: string | null;
  opens2: string | null;
  closes2: string | null;
  closed: boolean;
};

export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function to12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function rangesOf(day: WeekDay): [string, string][] {
  if (day.closed || !day.opens || !day.closes) return [];
  const ranges: [string, string][] = [[day.opens, day.closes]];
  if (day.opens2 && day.closes2) ranges.push([day.opens2, day.closes2]);
  return ranges;
}

/** "Closes in 30 min" / "Opens at 4:00 PM" for the given Manila time. */
export function nextChange(week: WeekDay[], weekday: number, now: string): string | null {
  const at = minutes(now);
  const today = week.find((row) => row.day === weekday);
  for (const [opens, closes] of today ? rangesOf(today) : []) {
    const start = minutes(opens);
    let end = minutes(closes);
    if (end <= start) end += 24 * 60;
    if (at >= start && at < end) {
      const left = end - at;
      return left <= 60 ? `Closes in ${left} min` : `Open until ${to12h(closes)}`;
    }
    if (at < start) return `Opens at ${to12h(opens)}`;
  }
  for (let ahead = 1; ahead <= 7; ahead++) {
    const row = week.find((item) => item.day === (weekday + ahead) % 7);
    const first = row ? rangesOf(row)[0] : undefined;
    if (first) {
      const when = ahead === 1 ? "tomorrow" : DAY_NAMES[row!.day];
      return `Opens ${when} at ${to12h(first[0])}`;
    }
  }
  return null;
}

/** The Manila weekday (0 = Monday) and "HH:MM" of a moment. */
export function manilaNow(date = new Date()): { weekday: number; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { weekday, time: `${get("hour")}:${get("minute")}` };
}
