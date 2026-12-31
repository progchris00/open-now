import { PrototypeScreen } from "../../../../features/migration/PrototypeScreens";

export const metadata = { title: "Rider arrival" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PrototypeScreen kind="rider-arrived" entityId={orderId} />;
}
