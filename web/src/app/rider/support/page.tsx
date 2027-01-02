"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { HelpCentre } from "@/features/support/HelpCentre";

/** UI61: the rider's Customer service is a help centre; chat is one step in. */
export default function Page() {
  return <RiderGate>{() => <HelpCentre />}</RiderGate>;
}
