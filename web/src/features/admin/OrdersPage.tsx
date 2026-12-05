"use client";

/**
 * /admin/orders behind the admin gate. A client component, because the gate
 * takes a render function and server pages may not pass functions to client
 * components (F1).
 */
import { AdminGate } from "./AdminGate";
import { OrdersScreen } from "./OrdersScreen";

export function OrdersPage({ initialId }: { initialId: number | null }) {
  return <AdminGate>{() => <OrdersScreen initialId={initialId} />}</AdminGate>;
}
