import { OrdersPage } from "@/features/admin/OrdersPage";

export const metadata = { title: "Orders" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const initialId = id && /^\d+$/.test(id) ? Number(id) : null;
  return <OrdersPage initialId={initialId} />;
}
