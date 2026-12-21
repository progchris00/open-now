"use client";

/**
 * M4 Senior/PWD discount: the shop sets its own percentage, never below the
 * legal floor (RA 9994, RA 10754: 20 %). Customers see it at checkout and on
 * receipts.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type MerchantShop, useSetDiscountPercent } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { formatPercent } from "@/lib/money";

export function SeniorPwdCard({ shop }: { shop: MerchantShop }) {
  const save = useSetDiscountPercent();
  const [percent, setPercent] = useState(String(Number(shop.senior_pwd_percent)));
  const [problem, setProblem] = useState("");
  const floor = Number(shop.senior_pwd_min_percent);

  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Senior/PWD discount</h2>
      <p className="text-sm text-muted">
        At least {formatPercent(floor)} by law. It applies to items you mark &quot;Senior/PWD
        discount applies&quot;.
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(percent);
          if (!Number.isFinite(value) || value < floor || value > 100) {
            setProblem(`The discount must be at least ${formatPercent(floor)}.`);
            return;
          }
          setProblem("");
          save.mutate(percent);
        }}
      >
        <Field label="Senior/PWD discount (%)">
          <Input
            inputMode="decimal"
            value={percent}
            onChange={(event) => setPercent(event.target.value)}
            className="w-32"
          />
        </Field>
        <Button type="submit" disabled={save.isPending}>
          Save discount
        </Button>
      </form>
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      {save.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(save.error, "The discount could not be saved.")}
        </p>
      )}
      {save.isSuccess && <p className="text-sm text-muted">Saved.</p>}
    </Card>
  );
}
