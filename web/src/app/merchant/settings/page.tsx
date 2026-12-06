"use client";

import { useSignOut } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertSettings } from "@/features/merchant/AlertSettings";
import { MerchantGate } from "@/features/merchant/MerchantGate";
import { OrderRulesCard } from "@/features/merchant/OrderRulesCard";
import { OwnRiderCard } from "@/features/merchant/OwnRiderCard";
import { PaymentQrCard } from "@/features/merchant/PaymentQrCard";
import { ReviewsCard } from "@/features/merchant/ReviewsCard";
import { SeniorPwdCard } from "@/features/merchant/SeniorPwdCard";
import { CustomerModeSwitch } from "@/features/shell/CustomerModeSwitch";

export default function Page() {
  const signOut = useSignOut();
  return (
    <MerchantGate>
      {(shop) => (
        <div className="grid gap-6">
          <h1 className="text-2xl font-bold">Settings</h1>
          <Card>
            <CustomerModeSwitch />
          </Card>
          <Card>
            <AlertSettings />
          </Card>
          <OwnRiderCard />
          <SeniorPwdCard shop={shop} />
          <PaymentQrCard />
          <OrderRulesCard />
          <ReviewsCard />
          <Button
            variant="ghost"
            className="justify-self-start"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
        </div>
      )}
    </MerchantGate>
  );
}
