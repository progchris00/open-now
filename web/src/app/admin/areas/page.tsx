"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { AreasScreen } from "@/features/admin/AreasScreen";

/** A3 Service areas: center, radius and barangays of each area. */
export default function Page() {
  return <AdminGate>{() => <AreasScreen />}</AdminGate>;
}
