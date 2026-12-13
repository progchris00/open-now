import { RegionPageGate } from "@/features/admin/RegionPageGate";

export const metadata = { title: "Region" };

/** UI21-3: one region and every area in it. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <RegionPageGate code={/^(\d{9}|none)$/.test(code) ? code : "invalid"} />;
}
