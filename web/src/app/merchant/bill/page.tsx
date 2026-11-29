"use client";

import { BillScreen } from "@/features/merchant/BillScreen";
import { MerchantGate } from "@/features/merchant/MerchantGate";

export default function Page() {
  return <MerchantGate>{() => <BillScreen />}</MerchantGate>;
}
