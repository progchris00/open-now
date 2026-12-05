"use client";

import { RiderAccount } from "@/features/rider/RiderAccount";
import { RiderGate } from "@/features/rider/RiderGate";

export default function Page() {
  return <RiderGate>{() => <RiderAccount />}</RiderGate>;
}
