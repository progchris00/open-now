"use client";

/**
 * A5 Cash problems and returns (S4-08.2): every cash problem a shop
 * reported, with the order's cash records, decided with a note and an
 * optional correcting record (never an edit). Desktop: two columns.
 */
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { type CashCase, useCashCases, useDecideCashCase } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

const PARTIES = ["customer", "rider", "shop", "platform", "coordinator"];

function CaseCard({ item }: { item: CashCase }) {
  const decide = useDecideCashCase();
  const [note, setNote] = useState("");
  const [correct, setCorrect] = useState(false);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState("rider");
  const [to, setTo] = useState("shop");

  return (
    <article className="grid gap-3 rounded-card border border-line bg-surface p-4 xl:p-5">
      <h2 className="text-heading">
        <Link href={`/admin/orders?id=${item.id}`} className="text-brand underline-offset-2 hover:underline">
          Order #{item.id}
        </Link>{" "}
        · {item.shop_name}
      </h2>
      <p className="flex items-start gap-2 rounded-control bg-danger-soft px-3 py-2 font-bold text-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {item.cash_issue}
      </p>
      {item.cash.length > 0 && (
        <ul aria-label="Cash records" className="grid gap-1 text-sm text-muted">
          {item.cash.map((line, index) => (
            <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>
                <code className="font-mono text-xs">{line.type}</code> · {line.from_party} → {line.to_party}
              </span>
              <span className="font-bold text-ink tabular-nums">{formatPeso(line.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          decide.mutate({
            id: item.id,
            note: note.trim(),
            correction: correct
              ? { amount: (Number(amount) || 0).toFixed(2), from_party: from, to_party: to }
              : undefined,
          });
        }}
      >
        <Field label="Decision note">
          <Input required maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={correct}
            onChange={(event) => setCorrect(event.target.checked)}
            className="size-4 accent-brand"
          />
          Add a correction
        </label>
        {correct && (
          <div className="grid grid-cols-3 gap-2">
            <Field label="Amount">
              <Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="From">
              <Select value={from} onChange={(e) => setFrom(e.target.value)}>
                {PARTIES.map((party) => (
                  <option key={party}>{party}</option>
                ))}
              </Select>
            </Field>
            <Field label="To">
              <Select value={to} onChange={(e) => setTo(e.target.value)}>
                {PARTIES.map((party) => (
                  <option key={party}>{party}</option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        {decide.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(decide.error, "The case could not be closed.")}
          </p>
        )}
        <Button type="submit" disabled={decide.isPending}>
          Close the case
        </Button>
      </form>
    </article>
  );
}

export function MoneyScreen() {
  const cases = useCashCases();
  if (cases.isPending) return <LoadingState skeleton />;
  if (cases.isError) {
    return <ErrorState message="Cash problems could not be loaded." onRetry={() => void cases.refetch()} />;
  }
  return (
    <section aria-labelledby="money-heading" className="grid gap-4">
      <h2 id="money-heading" className="sr-only">
        Cash problems
      </h2>
      {cases.data.length === 0 && <EmptyState title="No cash problems." />}
      <div className="grid gap-3 xl:grid-cols-2">
        {cases.data.map((item) => (
          <CaseCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
