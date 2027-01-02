"use client";

import { AllRegionsDesk } from "@/admin/areas/Regions";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI21: every region and the Openow areas in each. */
export default function Page() {
  return <AdminGate>{() => <AllRegionsDesk />}</AdminGate>;
}
