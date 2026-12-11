import { RiderPageGate } from "@/features/admin/RiderPageGate";

export const metadata = { title: "Rider" };

/** UI15-7: one rider's page. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RiderPageGate id={/^\d+$/.test(id) ? Number(id) : 0} />;
}
