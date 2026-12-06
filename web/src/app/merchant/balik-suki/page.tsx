"use client";

import { MerchantGate } from "@/features/merchant/MerchantGate";
import { MerchantSuki } from "@/features/suki/MerchantSuki";

export default function Page() {
  return <MerchantGate>{() => <MerchantSuki />}</MerchantGate>;
}
