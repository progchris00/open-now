"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderOrderDetail } from "@/features/rider/RiderOrderDetail";

export function RiderOrderPage({ id }: { id: number }) {
  return <RiderGate>{() => <RiderOrderDetail id={id} />}</RiderGate>;
}
