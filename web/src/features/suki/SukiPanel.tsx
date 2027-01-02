"use client";

/** T3: on the shop page, the customer's points here and the rewards. */
import { useShopSuki } from "@/api/suki";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCartStore } from "@/features/customer/cart/store";

export function SukiPanel({ shopId, shopName }: { shopId: number; shopName: string }) {
  const suki = useShopSuki(shopId);
  const chosen = useCartStore((state) => state.reward);
  const setReward = useCartStore((state) => state.setReward);
  if (!suki.data?.running) return null;
  const data = suki.data;
  return (
    <Card className="grid gap-2">
      <h2 className="font-bold">Balik Suki</h2>
      <p>
        You have <span className="font-bold">{data.available} points</span> here
        {data.pending > 0 ? ` (${data.pending} more after the complaint window)` : ""}.
      </p>
      {data.peso_per_point && (
        <p className="text-sm text-muted">1 point for every ₱{Number(data.peso_per_point)} of items.</p>
      )}
      <ul className="grid gap-1">
        {data.rewards.map((reward) => {
          const picked = chosen?.id === reward.id;
          return (
            <li key={reward.id} className="flex items-center justify-between gap-2">
              <span>
                {reward.product_name} · {reward.points} points
              </span>
              <Button
                size="sm"
                variant={picked ? "secondary" : "primary"}
                disabled={!picked && data.available < reward.points}
                onClick={() =>
                  setReward(
                    { id: shopId, name: shopName },
                    picked ? null : { id: reward.id, name: reward.product_name, points: reward.points },
                  )
                }
              >
                {picked ? "Remove" : "Redeem"}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

