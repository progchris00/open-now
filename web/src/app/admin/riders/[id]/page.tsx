import { RiderPageGate } from "@/features/admin/RiderPageGate";

/** UI15-7: one rider's page. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RiderPageGate id={/^\d+$/.test(id) ? Number(id) : 0} />;
}
