"use client";

import { RiderGate } from "@/features/rider/RiderGate";
import { RiderWallet } from "@/features/rider/wallet/RiderWallet";

/** UI41-3: Wallet (Earnings before). */
export default function Page() {
  return <RiderGate>{() => <RiderWallet />}</RiderGate>;
}
