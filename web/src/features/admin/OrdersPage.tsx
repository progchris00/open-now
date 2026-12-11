"use client";

/**
 * /admin/orders behind the admin gate. A client component, because the gate
 * takes a render function and server pages may not pass functions to client
 * components (F1). UI4-4: the rebuilt orders page.
 */
import { OrdersDesk } from "@/admin/orders/OrdersDesk";

import { AdminGate } from "./AdminGate";

export function OrdersPage({ initialId }: { initialId: number | null }) {
  return <AdminGate>{() => <OrdersDesk initialId={initialId} />}</AdminGate>;
}
