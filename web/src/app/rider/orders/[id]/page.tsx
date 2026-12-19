import { RiderOrderPage } from "./RiderOrderPage";

export const metadata = { title: "Order" };

/** UI39-4: one of the rider's past orders. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RiderOrderPage id={/^\d+$/.test(id) ? Number(id) : 0} />;
}
