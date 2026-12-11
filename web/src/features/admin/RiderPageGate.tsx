"use client";

/** /admin/riders/[id] behind the admin gate. */
import { RiderPage } from "@/admin/riders/RiderPage";

import { AdminGate } from "./AdminGate";

export function RiderPageGate({ id }: { id: number }) {
  return <AdminGate>{() => <RiderPage id={id} />}</AdminGate>;
}
