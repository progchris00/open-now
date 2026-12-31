import { PrototypeScreen } from "../../../../features/migration/PrototypeScreens";

export const metadata = { title: "Confirm your order" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PrototypeScreen kind="unusual-activity" entityId={orderId} />;
}
