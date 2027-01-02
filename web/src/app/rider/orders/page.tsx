"use client";

import { Suspense } from "react";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderOrders } from "@/features/rider/RiderOrders";

/** UI39-4: the rider's order history. */
export default function Page() {
  return (
    <Suspense>
      <RiderGate>{() => <RiderOrders />}</RiderGate>
    </Suspense>
  );
}
