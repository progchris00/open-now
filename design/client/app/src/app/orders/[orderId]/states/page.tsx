import { PrototypeScreen } from "../../../../features/migration/PrototypeScreens";

export const metadata = { title: "Order updates" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PrototypeScreen kind="order-states" entityId={orderId} />;
}
