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
  { key: "slowest_area", label: "Slowest area for riders" },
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

/** UI8-5: the pieces a custom figure is built from (same as the server). */
export const MEASURE_OPTIONS = [
  { key: "orders", label: "Number of orders", panels: ["figures"] },
  { key: "sales", label: "Sales (delivered)", panels: ["figures", "cash"] },
  { key: "avg_order_value", label: "Average order value", panels: ["figures"] },
  { key: "delivery_minutes", label: "Delivery time (average)", panels: ["figures"] },
  { key: "cancelled_share", label: "Cancelled or failed", panels: ["figures"] },
  { key: "customers", label: "Customers who ordered", panels: ["figures"] },
  { key: "new_customers", label: "New customers", panels: ["figures"] },
  { key: "riders_online", label: "Riders online (now)", panels: ["figures"] },
  { key: "cash_with_riders", label: "Cash with riders (now)", panels: ["figures", "cash"] },
  { key: "bills_collected", label: "Bills collected", panels: ["cash"] },
  { key: "bills_open", label: "Bills still open (now)", panels: ["cash"] },
  { key: "refunds", label: "Refunds", panels: ["cash"] },
] as const;

export const PERIOD_OPTIONS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This week" },
  { key: "this_month", label: "This month" },
  { key: "last_7", label: "Last 7 days" },
  { key: "last_30", label: "Last 30 days" },
] as const;

export const COMPARE_OPTIONS = [
  { key: "none", label: "Nothing" },
  { key: "last_week", label: "Same time last week" },
  { key: "previous", label: "The period before" },
] as const;

export const COMPARE_NOTE: Record<string, string> = {
  last_week: "vs same time last week",
  previous: "vs the period before",
};

export const MAX_CUSTOM = 12;
