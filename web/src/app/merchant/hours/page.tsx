"use client";

import { HoursForm } from "@/features/merchant/HoursForm";
import { MerchantGate } from "@/features/merchant/MerchantGate";

export default function Page() {
  return <MerchantGate>{() => <HoursForm />}</MerchantGate>;
}
