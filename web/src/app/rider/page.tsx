"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderHome } from "@/features/rider/RiderHome";

export default function Page() {
  return <RiderGate>{() => <RiderHome />}</RiderGate>;
}
