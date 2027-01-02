/**
 * UI14-2: every admin table, by the key its pager saves rows-per-page under
 * (a Table's prefKey, or its caption made into a key). Settings → Tables lists
 * these; a test fails when a new table is missing here.
 */
export const ADMIN_TABLES: { key: string; label: string }[] = [
  { key: "orders", label: "Orders" },
  { key: "people", label: "People" },
  { key: "shops", label: "Shops" },
  { key: "riders", label: "Riders" },
  { key: "deliveries", label: "A rider's deliveries" },
  { key: "shops-today", label: "Shops today" },
  { key: "region-areas", label: "A region's areas" },
  { key: "shop-income", label: "Shop income and bills" },
  { key: "bills", label: "Bills" },
  { key: "online-payments-that-need-you", label: "Online payments" },
  { key: "cash-problems", label: "Cash problems" },
  { key: "complaints", label: "Complaints" },
  { key: "items-going-back-to-shops", label: "Items going back to shops" },
  { key: "reviews", label: "Reviews" },
  { key: "blocked-numbers", label: "Blocked numbers" },
  { key: "audit-log", label: "Audit log" },
];
