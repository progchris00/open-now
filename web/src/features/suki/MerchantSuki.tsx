"use client";

/** T3: the shop's Balik Suki page: join, earn rule, tier extras, rewards. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { useMerchantProducts } from "@/api/merchant";
import {
  useAddSukiReward,
  useSaveSukiProgram,
  useSukiProgram,
  useSukiRewards,
  useSukiStats,
  useToggleSukiReward,
} from "@/api/suki";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/field";

export function MerchantSuki() {
  const program = useSukiProgram();
  const save = useSaveSukiProgram();
  const stats = useSukiStats();
  const confirm = useConfirm();
  const [peso, setPeso] = useState<string | null>(null);
  const [gold, setGold] = useState<string | null>(null);
  if (!program.data) return null;
  const data = program.data;
  const pesoValue = peso ?? String(Number(data.peso_per_point ?? 10));
  const goldValue = gold ?? String(Number(data.gold_multiplier ?? 1));

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      <h1 className="text-2xl font-bold">Balik Suki</h1>
      <Card className="grid gap-3">
        <p className="text-muted">
          Your own points for returning customers. Points belong to your shop only.
        </p>
        <Field label="1 point for every ₱ of items">
          <Input inputMode="decimal" value={pesoValue} onChange={(event) => setPeso(event.target.value)} />
        </Field>
        <Field label="Extra points for Gold customers (×)">
          <Input inputMode="decimal" value={goldValue} onChange={(event) => setGold(event.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate({ active: true, peso_per_point: pesoValue, gold_multiplier: goldValue })
            }
          >
            {data.active ? "Save" : "Turn on Balik Suki"}
          </Button>
          {data.active && (
            <Button variant="ghost" disabled={save.isPending} onClick={async () => {
                const answer = await confirm({
                  title: "Turn off Balik Suki?",
                  body: "Customers can still redeem their points for a while, then they end.",
                  confirmLabel: "Turn off",
                  danger: true,
                });
                if (answer.ok) save.mutate({ active: false });
              }}>
              Turn off
            </Button>
          )}
        </div>
        {save.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(save.error, "Balik Suki could not be saved.")}
          </p>
        )}
        {data.left_at && !data.active && (
          <p className="text-sm text-muted">Off. Customers can still redeem for a while.</p>
        )}
      </Card>
      {stats.data && (
        <Card>
          <p>
            Members: {stats.data.members} · Points given: {stats.data.given} · Redeemed:{" "}
            {stats.data.redeemed}
          </p>
        </Card>
      )}
      <Rewards />
    </div>
  );
}

function Rewards() {
  const rewards = useSukiRewards();
  const products = useMerchantProducts();
  const add = useAddSukiReward();
  const toggle = useToggleSukiReward();
  const [product, setProduct] = useState("");
  const [points, setPoints] = useState("");
  return (
    <Card className="grid gap-3">
      <h2 className="font-bold">Rewards</h2>
      <ul className="grid gap-1">
        {rewards.data?.map((reward) => (
          <li key={reward.id} className="flex items-center justify-between gap-2">
            <span>
              {reward.product_name} · {reward.points} points{reward.active ? "" : " (off)"}
            </span>
            <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: reward.id, active: !reward.active })}>
              {reward.active ? "Turn off" : "Turn on"}
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
        <Field label="Product">
          <Select value={product} onChange={(event) => setProduct(event.target.value)}>
            <option value="">Choose a product</option>
            {products.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Points needed">
          <Input inputMode="numeric" value={points} onChange={(event) => setPoints(event.target.value)} />
        </Field>
        <Button
          disabled={!product || !points || add.isPending}
          onClick={() =>
            add.mutate(
              { product: Number(product), points: Number(points) },
              {
                onSuccess: () => {
                  setProduct("");
                  setPoints("");
                },
              },
            )
          }
        >
          Add reward
        </Button>
      </div>
      {add.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(add.error, "The reward could not be added.")}
        </p>
      )}
    </Card>
  );
}
