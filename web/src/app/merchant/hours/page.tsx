"use client";

import { HoursForm } from "@/features/merchant/HoursForm";
import { MerchantGate } from "@/features/merchant/MerchantGate";
import { ShopPhotoCard } from "@/features/merchant/ShopPhotoCard";

export default function Page() {
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid gap-6">
          <ShopPhotoCard shop={shop} />
          <HoursForm />
        </div>
      )}
    </MerchantGate>
  );
}
