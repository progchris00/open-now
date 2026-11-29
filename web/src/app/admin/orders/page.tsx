import { AdminGate } from "@/features/admin/AdminGate";
import { OrdersScreen } from "@/features/admin/OrdersScreen";

export const metadata = { title: "Orders" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const initialId = id && /^\d+$/.test(id) ? Number(id) : null;
  return <AdminGate>{() => <OrdersScreen initialId={initialId} />}</AdminGate>;
}
