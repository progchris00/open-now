import { PrototypeScreen } from "../../../../features/migration/PrototypeScreens";

export const metadata = { title: "Delivered" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PrototypeScreen kind="delivered" entityId={orderId} />;
}
