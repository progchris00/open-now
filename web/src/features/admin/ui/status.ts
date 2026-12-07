/** UI3-4: order statuses in an admin's words, with a badge tone. */
type Tone = "neutral" | "good" | "warning" | "danger" | "info";

const ORDER_STATUS: Record<string, [string, Tone]> = {
  new: ["New", "info"],
  accepted: ["Accepted", "info"],
  preparing: ["Preparing", "info"],
  ready: ["Ready for pickup", "warning"],
  with_rider: ["With rider", "info"],
  delivered: ["Delivered", "good"],
  rejected: ["Rejected", "danger"],
  cancelled: ["Cancelled", "danger"],
  failed: ["Failed delivery", "danger"],
  not_collected: ["Not collected", "danger"],
};

export function orderStatus(status: string | undefined): { label: string; tone: Tone } {
  const [label, tone] = ORDER_STATUS[status ?? "new"] ?? [status ?? "Unknown", "neutral" as Tone];
  return { label, tone };
}

/** "12 min", "2 h 5 min", "3 days": how long something has waited. */
export function waited(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
