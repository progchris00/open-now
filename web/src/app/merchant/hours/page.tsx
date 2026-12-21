"use client";

import { ClosuresCard } from "@/features/merchant/ClosuresCard";
import { HoursForm } from "@/features/merchant/HoursForm";
import { MerchantGate } from "@/features/merchant/MerchantGate";
import { ShopPhotoCard } from "@/features/merchant/ShopPhotoCard";
import { StaffCard } from "@/features/merchant/StaffCard";

export default function Page() {
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <ShopPhotoCard shop={shop} />
          <HoursForm />
          <ClosuresCard />
          <StaffCard />
        </div>
      )}
    </MerchantGate>
  );
}
