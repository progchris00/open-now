"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderTask } from "@/features/rider/RiderTask";

export default function Page() {
  return <RiderGate>{() => <RiderTask />}</RiderGate>;
}
