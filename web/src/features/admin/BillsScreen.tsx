"use client";

/** A6 Monthly bills (S4-05.2): every shop's bill and recording a cash payment. */
import { useState } from "react";

import { type Bill, useAdminBills, useRecordPayment } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatDay, formatMonth, formatPeso } from "@/lib/money";

function PaymentDialog({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const pay = useRecordPayment();
  const [amount, setAmount] = useState(bill.balance);
  const [receipt, setReceipt] = useState("");
  const [coordinator, setCoordinator] = useState("");
  return (
    <Dialog title={`Payment for ${bill.shop_name}`} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          pay.mutate(
            {
              id: bill.id,
              body: {
                amount: (Number(amount) || 0).toFixed(2),
                receipt_number: receipt.trim(),
                coordinator: coordinator.trim(),
              },
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Field label="Amount">
          <Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Receipt number">
          <Input required value={receipt} onChange={(e) => setReceipt(e.target.value)} />
        </Field>
        <Field label="Coordinator">
          <Input required value={coordinator} onChange={(e) => setCoordinator(e.target.value)} />
        </Field>
        {pay.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(pay.error, "The payment could not be saved.")}
          </p>
        )}
        <Button type="submit" disabled={pay.isPending}>
          Save payment
        </Button>
      </form>
    </Dialog>
  );
}

export function BillsScreen() {
  const bills = useAdminBills();
  const [paying, setPaying] = useState<Bill | null>(null);
  if (bills.isPending) return <LoadingState />;
  if (bills.isError) {
    return <ErrorState message="Bills could not be loaded." onRetry={() => void bills.refetch()} />;
  }

  return (
    <section aria-labelledby="bills-heading" className="grid gap-4">
      <h1 id="bills-heading" className="text-2xl font-bold">
        Monthly bills
      </h1>
      {bills.data.length === 0 && <EmptyState title="No bills yet." />}
      <div className="grid gap-3 xl:grid-cols-2">
        {bills.data.map((bill) => (
          <article key={bill.id} className="grid gap-1 rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">{bill.shop_name}</h2>
              <Badge tone={bill.status === "paid" ? "good" : "warning"}>{bill.status}</Badge>
            </div>
            <p className="text-sm text-muted">
              {formatMonth(bill.month)} · {formatPeso(bill.total)} · due {formatDay(bill.due_date)}
            </p>
            {bill.status !== "paid" && (
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">Balance {formatPeso(bill.balance)}</p>
                <Button size="sm" onClick={() => setPaying(bill)}>
                  Record payment
                </Button>
              </div>
            )}
          </article>
        ))}
      </div>
      {paying && <PaymentDialog bill={paying} onClose={() => setPaying(null)} />}
    </section>
  );
}
