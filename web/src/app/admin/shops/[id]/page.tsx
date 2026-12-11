import { ShopPageGate } from "@/features/admin/ShopPageGate";

export const metadata = { title: "Shop" };

/** UI15-6: one shop's page. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShopPageGate id={/^\d+$/.test(id) ? Number(id) : 0} />;
}
