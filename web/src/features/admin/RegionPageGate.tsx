"use client";

/** /admin/areas/regions/[code] behind the admin gate. */
import { RegionDesk } from "@/admin/areas/RegionDesk";

import { AdminGate } from "./AdminGate";

export function RegionPageGate({ code }: { code: string }) {
  return <AdminGate>{() => <RegionDesk code={code} />}</AdminGate>;
}
