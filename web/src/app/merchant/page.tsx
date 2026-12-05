"use client";

import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { CheckInCard } from "@/features/merchant/CheckInCard";
import { MerchantGate } from "@/features/merchant/MerchantGate";

/** The merchant's home: today's check-in, then the orders board. */
export default function Page() {
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid gap-4">
          <h1 className="text-2xl font-bold">{shop.name}</h1>
          <CheckInCard />
          <Link href="/merchant/orders" className={buttonVariants({ size: "lg" })}>
            Open the orders board
          </Link>
          <Link href="/merchant/inquiries" className={buttonVariants({ variant: "secondary" })}>
            Inquiries from customers
          </Link>
        </div>
      )}
    </MerchantGate>
  );
}
