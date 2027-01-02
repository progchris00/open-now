"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderMe } from "@/features/rider/me/RiderMe";

/** UI41-4: Me (Account before). */
export default function Page() {
  return <RiderGate>{() => <RiderMe />}</RiderGate>;
}
