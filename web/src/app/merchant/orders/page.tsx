"use client";

import { MerchantGate } from "@/features/merchant/MerchantGate";
import { OrdersBoard } from "@/features/merchant/OrdersBoard";

export default function Page() {
  return <MerchantGate>{() => <OrdersBoard />}</MerchantGate>;
}
