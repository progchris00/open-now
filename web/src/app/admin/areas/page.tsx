"use client";

import { AreasDesk } from "@/admin/areas/AreasDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** A3 / AD1 / UI4-6 Service areas: center, radius and barangays of each area. */
export default function Page() {
  return <AdminGate>{() => <AreasDesk />}</AdminGate>;
}
