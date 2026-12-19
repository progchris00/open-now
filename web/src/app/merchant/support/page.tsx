"use client";

import { MerchantGate } from "@/features/merchant/MerchantGate";
import { SupportChat } from "@/features/support/SupportChat";

/** UI16-5: Openow support for the shop. */
export default function Page() {
  return <MerchantGate>{() => <SupportChat />}</MerchantGate>;
}
