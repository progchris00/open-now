"use client";

import { CheckInCard } from "@/features/merchant/CheckInCard";
import { MerchantGate } from "@/features/merchant/MerchantGate";

export default function Page() {
  return <MerchantGate>{() => <CheckInCard />}</MerchantGate>;
}
