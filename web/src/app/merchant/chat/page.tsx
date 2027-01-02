"use client";

import { ShopInbox } from "@/features/chat/ShopInbox";
import { MerchantGate } from "@/features/merchant/MerchantGate";

export default function Page() {
  return <MerchantGate>{() => <ShopInbox />}</MerchantGate>;
}
