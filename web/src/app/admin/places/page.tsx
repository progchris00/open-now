"use client";

import { PlacesToFix } from "@/admin/places/PlacesToFix";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI16-6 Places to fix. */
export default function Page() {
  return <AdminGate>{() => <PlacesToFix />}</AdminGate>;
}
