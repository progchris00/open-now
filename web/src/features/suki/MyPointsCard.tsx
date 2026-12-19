"use client";

/** T3: the customer's points per shop, on Account. */
import { useMyPoints } from "@/api/suki";
import { Card } from "@/components/ui/card";

export function MyPointsCard() {
  const points = useMyPoints();
  if (!points.data?.length) return null;
  return (
    <Card className="grid gap-1">
      <h2 className="font-bold">Balik Suki points</h2>
      <ul>
        {points.data.map((row) => (
          <li key={row.shop_id}>
            {row.shop_name}: {row.available} points
            {row.pending > 0 ? ` (+${row.pending} pending)` : ""}
          </li>
        ))}
      </ul>
    </Card>
  );
}
