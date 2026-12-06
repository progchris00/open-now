"use client";

/** T2: the shop's own stricter cash rules (never above Openow's limits). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { api, errorMessage, unwrap } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";

type Rules = { max_cod_total?: string | null; online_required_above?: string | null };

export function OrderRulesCard() {
  const client = useQueryClient();
  const rules = useQuery({
    queryKey: ["merchant", "order-rules"],
    queryFn: () => unwrap(api.GET("/api/merchant/order-rules")),
  });
  const save = useMutation({
    mutationFn: (body: Rules) => unwrap(api.PATCH("/api/merchant/order-rules", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["merchant", "order-rules"] }),
  });
  const [edits, setEdits] = useState<Rules>({});
  if (!rules.data) return null;
  const value = (key: keyof Rules) => edits[key] ?? rules.data[key] ?? "";
  const set = (key: keyof Rules) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setEdits((old) => ({ ...old, [key]: event.target.value }));

  return (
    <Card className="grid gap-3">
      <h2 className="font-bold">Large orders</h2>
      <p className="text-sm text-muted">
        Leave empty to use Openow&apos;s limits. Your limits can only be lower.
      </p>
      <Field label="Most cash per order (₱)">
        <Input inputMode="decimal" value={value("max_cod_total")} onChange={set("max_cod_total")} />
      </Field>
      <Field label="Online payment needed above (₱)">
        <Input
          inputMode="decimal"
          value={value("online_required_above")}
          onChange={set("online_required_above")}
        />
      </Field>
      <Button
        className="justify-self-start"
        disabled={save.isPending}
        onClick={() =>
          save.mutate({
            max_cod_total: value("max_cod_total") || null,
            online_required_above: value("online_required_above") || null,
          })
        }
      >
        Save
      </Button>
      {save.isSuccess && <p role="status">Saved.</p>}
      {save.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(save.error, "Your rules could not be saved.")}
        </p>
      )}
    </Card>
  );
}
