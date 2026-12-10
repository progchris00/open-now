/**
 * UI7-6 What an admin may show on the dashboard: the figures strip (2-6) and
 * the cash & payments panel (1-4). Same keys and limits as the server.
 */
export const FIGURE_OPTIONS = [
  { key: "orders", label: "Orders today" },
  { key: "sales", label: "Sales (delivered)" },
  { key: "delivery_minutes", label: "Average delivery" },
  { key: "cancelled_share", label: "Cancelled or failed" },
  { key: "avg_order_value", label: "Average order value" },
  { key: "open_orders", label: "Orders in progress" },
  { key: "waiting_for_rider", label: "Waiting for a rider" },
  { key: "riders_online", label: "Riders online" },
  { key: "new_customers", label: "New customers today" },
  { key: "repeat_rate", label: "Repeat customers" },
] as const;

export const CASH_OPTIONS = [
  { key: "cash_with_riders", label: "Cash riders carry now" },
  { key: "bills_collected_this_month", label: "Bills collected this month" },
  { key: "bills_due", label: "Bills still open" },
  { key: "bills_overdue", label: "Overdue bills" },
  { key: "payments_to_check", label: "Payments to check" },
  { key: "refunds_this_month", label: "Refunds this month" },
] as const;

export type FigureKey = (typeof FIGURE_OPTIONS)[number]["key"];
export type CashKey = (typeof CASH_OPTIONS)[number]["key"];

export const DEFAULT_FIGURES: FigureKey[] = ["orders", "sales", "delivery_minutes", "cancelled_share"];
export const DEFAULT_CASH: CashKey[] = ["cash_with_riders", "bills_collected_this_month", "bills_due"];
export const LIMITS = { figures: [2, 6], cash: [1, 4] } as const;

export const labelOf = (key: string) =>
  [...FIGURE_OPTIONS, ...CASH_OPTIONS].find((option) => option.key === key)?.label ?? key;
