"use client";

import { ProductsScreen } from "@/features/merchant/ProductsScreen";
import { MerchantGate } from "@/features/merchant/MerchantGate";

export default function Page() {
  return <MerchantGate>{() => <ProductsScreen />}</MerchantGate>;
}
