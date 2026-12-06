"use client";

import { ClosuresCard } from "@/features/merchant/ClosuresCard";
import { HoursForm } from "@/features/merchant/HoursForm";
import { MerchantGate } from "@/features/merchant/MerchantGate";
import { SeniorPwdCard } from "@/features/merchant/SeniorPwdCard";
import { ShopPhotoCard } from "@/features/merchant/ShopPhotoCard";
import { StaffCard } from "@/features/merchant/StaffCard";

export default function Page() {
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid gap-6">
          <ShopPhotoCard shop={shop} />
          <SeniorPwdCard shop={shop} />
          <HoursForm />
          <ClosuresCard />
          <StaffCard />
        </div>
      )}
    </MerchantGate>
  );
}
