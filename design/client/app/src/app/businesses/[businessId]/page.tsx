import { PrototypeScreen } from "../../../features/migration/PrototypeScreens";

export const metadata = { title: "Business" };

export default async function Page({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  return <PrototypeScreen kind="business" entityId={businessId} />;
}
