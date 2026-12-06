"use client";

/** T1: the customer's tier (a trust level earned by delivered orders). */
import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/api/client";
import { Card } from "@/components/ui/card";

export const TIER_LABELS: Record<string, string> = {
  basic: "Basic",
  silver: "Silver",
  gold: "Gold",
  diamond: "Diamond",
};

export function nextTierText(next: string | null | undefined, count: number): string {
  if (!next) return "You're at the top tier. Thank you!";
  return `${count} more delivered ${count === 1 ? "order" : "orders"} to ${TIER_LABELS[next]}`;
}

export function TierCard() {
  const tier = useQuery({
    queryKey: ["me", "tier"],
    queryFn: () => unwrap(api.GET("/api/me/tier")),
  });
  if (!tier.data) return null;
  const data = tier.data;
  return (
    <Card className="grid gap-1">
      <h2 className="font-bold">Your tier: {TIER_LABELS[data.tier]}</h2>
      <p className="text-muted">{nextTierText(data.next_tier, data.orders_to_next)}</p>
      {data.strikes > 0 && (
        <p className="text-warning">
          {data.strikes === 1
            ? "Warning: one order was refused or not paid. Another one turns cash on delivery off for a while."
            : "Cash on delivery is off for now. You can still pay online."}
        </p>
      )}
    </Card>
  );
}

export function TierBadge({ tier }: { tier: string | null | undefined }) {
  if (!tier || tier === "basic") return null;
  return (
    <span className="rounded-full bg-brand-soft px-2 text-xs font-bold" aria-label={`${TIER_LABELS[tier]} customer`}>
      {TIER_LABELS[tier]}
    </span>
  );
}
