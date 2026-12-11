"use client";

import { MerchantGate } from "@/features/merchant/MerchantGate";
import { InquiriesInbox } from "@/features/support/InquiriesInbox";

export default function Page() {
  return <MerchantGate>{() => <InquiriesInbox />}</MerchantGate>;
}
