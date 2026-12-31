"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderInbox } from "@/features/rider/messages/RiderInbox";

/** UI77: Messages, the rider's inbox. */
export default function Page() {
  return <RiderGate>{() => <RiderInbox />}</RiderGate>;
}
