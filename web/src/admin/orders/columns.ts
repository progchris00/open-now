/** UI11-5: the orders table columns an admin can show (same as the server). */
export const ORDER_COLUMN_LABELS: Record<string, string> = {
  id: "Order",
  placed: "Placed",
  shop: "Shop",
  location: "Location",
  customer: "Customer",
  status: "Status",
  total: "Total",
  area: "Area",
  payment: "Payment",
  rider: "Rider",
  items: "Items",
  discount: "Senior/PWD",
  waiting: "Waiting",
  delivered_at: "Delivered at",
};
export const ORDER_COLUMN_KEYS = Object.keys(ORDER_COLUMN_LABELS);
export const FIXED_COLUMNS = ["id", "status"];
export const DEFAULT_ORDER_COLUMNS = ["id", "placed", "shop", "location", "customer", "status", "total"];
