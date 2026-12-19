import { notFound } from "next/navigation";

import { OrderStatus } from "@/features/customer/orders/OrderStatus";

export const metadata = { title: "Order status" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) notFound();
  return <OrderStatus orderId={orderId} />;
}
