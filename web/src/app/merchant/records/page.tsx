"use client";

import { MerchantGate } from "@/features/merchant/MerchantGate";
import { RecordsScreen } from "@/features/merchant/RecordsScreen";

export default function Page() {
  return <MerchantGate>{() => <RecordsScreen />}</MerchantGate>;
}
