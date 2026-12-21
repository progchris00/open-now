"use client";

import { DocumentsCard } from "@/features/merchant/DocumentsCard";
import { MerchantGate } from "@/features/merchant/MerchantGate";
import { ProfileForm } from "@/features/merchant/ProfileForm";
import { ProgressChart } from "@/features/merchant/ProgressChart";

export default function Page() {
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid gap-6">
          <h1 className="text-2xl font-bold">Profile</h1>
          <ProgressChart />
          <ProfileForm shop={shop} />
          <DocumentsCard />
        </div>
      )}
    </MerchantGate>
  );
}
