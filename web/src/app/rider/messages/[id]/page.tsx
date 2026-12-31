"use client";

import { useParams } from "next/navigation";

import { RiderGate } from "@/features/rider/RiderGate";
import { OrderChatPage } from "@/features/rider/messages/OrderChatPage";

/** UI77: one customer chat from the inbox. */
export default function Page() {
  const id = Number(useParams<{ id: string }>().id);
  return <RiderGate>{() => <OrderChatPage orderId={Number.isInteger(id) && id > 0 ? id : 0} />}</RiderGate>;
}
