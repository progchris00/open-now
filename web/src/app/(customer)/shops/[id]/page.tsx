import { notFound } from "next/navigation";

import { ShopPage } from "@/features/customer/shop/ShopPage";

/** C2 Add items. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shopId = Number(id);
  if (!Number.isInteger(shopId) || shopId <= 0) notFound();
  return <ShopPage shopId={shopId} />;
}
