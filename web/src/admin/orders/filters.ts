/** UI13-3: the filters an admin can show on the Orders page (Settings → Orders filters). */
export const ORDER_FILTER_KEYS = ["date", "status", "area", "payment", "problem", "shop", "rider", "discount", "total", "delivered"] as const;
export type OrderFilterKey = (typeof ORDER_FILTER_KEYS)[number];
export const DEFAULT_ORDER_FILTERS: OrderFilterKey[] = ["date", "status", "area", "payment", "problem"];

export const ORDER_FILTER_LABELS: Record<OrderFilterKey, string> = {
  date: "Date",
  status: "Status",
  area: "Area",
  payment: "Payment",
  problem: "Problem",
  shop: "Shop",
  rider: "Rider",
  discount: "Senior/PWD",
  total: "Total",
  delivered: "Delivered",
};

export const ORDER_FILTER_HELP: Record<OrderFilterKey, string> = {
  date: "When it was ordered",
  status: "Where the order is now",
  area: "Its service area",
  payment: "Cash or online",
  problem: "Only orders with a problem",
  shop: "One shop",
  rider: "Who delivered it, or no rider yet",
  discount: "Whether a Senior/PWD ID was used",
  total: "A peso range",
  delivered: "When it reached the door",
};

/** The address params each filter sets (cleared together). */
export const ORDER_FILTER_PARAMS: Record<OrderFilterKey, string[]> = {
  date: ["date"],
  status: ["status"],
  area: ["area"],
  payment: ["payment"],
  problem: ["problem"],
  shop: ["shop"],
  rider: ["rider"],
  discount: ["discount"],
  total: ["total_min", "total_max"],
  delivered: ["delivered_from", "delivered_to"],
};

export const STATUS_OPTIONS = [
  ["new", "New"],
  ["accepted", "Accepted"],
  ["preparing", "Preparing"],
  ["ready", "Ready"],
  ["with_rider", "With rider"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["rejected", "Rejected"],
  ["failed", "Failed delivery"],
] as const;

export const DATES = [
  ["", "Any time"],
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 days"],
  ["month", "This month"],
] as const;
