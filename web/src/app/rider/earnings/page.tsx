"use client";

import { RiderEarnings } from "@/features/rider/RiderEarnings";
import { RiderGate } from "@/features/rider/RiderGate";

export default function Page() {
  return <RiderGate>{() => <RiderEarnings />}</RiderGate>;
}
