"use client";

import { NotificationsScreen } from "@/features/notifications/NotificationsScreen";
import { RiderGate } from "@/features/rider/RiderGate";

/** UI39-2: riders see all their notifications inside the rider app. */
export default function Page() {
  return <RiderGate>{() => <NotificationsScreen />}</RiderGate>;
}
