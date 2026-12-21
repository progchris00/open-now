"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderRide } from "@/features/rider/ride/RiderRide";

/** UI41-2: Ride, the rider's one place for "now". */
export default function Page() {
  return <RiderGate>{() => <RiderRide />}</RiderGate>;
}
