"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { SupportChat } from "@/features/support/SupportChat";

/** UI16-5: Openow support for the rider. */
export default function Page() {
  return <RiderGate>{() => <SupportChat variant="messenger" />}</RiderGate>;
}
