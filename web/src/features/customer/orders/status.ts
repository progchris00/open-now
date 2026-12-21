/** Order statuses as customers read them (plan section 7). */
export const STEPS = [
  ["new", "New"],
  ["accepted", "Accepted"],
  ["preparing", "Preparing"],
  ["ready", "Ready"],
  ["with_rider", "With rider"],
  ["delivered", "Delivered"],
] as const;

const OTHER: Record<string, string> = {
  rejected: "Rejected",
  cancelled: "Cancelled",
  failed: "Failed delivery",
  not_collected: "Payment not collected",
};

export function statusLabel(status: string): string {
  return STEPS.find(([key]) => key === status)?.[1] ?? OTHER[status] ?? status;
}

export function isStopped(status: string): boolean {
  return status in OTHER;
}
