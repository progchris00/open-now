"use client";

/** M7: planned closures on future dates; customers see them on the shop page. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type ClosureReason,
  useCancelClosure,
  useClosures,
  usePlanClosures,
} from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { manilaToday } from "@/components/ui/date-input";
import { DateRangeInput } from "@/components/ui/date-range-input";

function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const day = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${(to || from)}T00:00:00Z`);
  while (day <= end && out.length < 60) {
    out.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

export function ClosuresCard() {
  const closures = useClosures();
  const plan = usePlanClosures();
  const cancel = useCancelClosure();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState<ClosureReason>("holiday");
  const [message, setMessage] = useState("");

  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Planned closures</h2>
      <p className="text-sm text-muted">
        Closed for Christmas or the fiesta? Plan it here; customers see it on your page.
      </p>
      <ul className="grid gap-1">
        {closures.data?.map((row) => (
          <li key={row.date} className="flex items-center justify-between gap-2">
            <span>
              {row.date}
              {row.message ? ` · ${row.message}` : ""}
            </span>
            <Button size="sm" variant="secondary" onClick={() => cancel.mutate(row.date)}>
              Reopen {row.date}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          plan.mutate(
            { dates: datesBetween(from, to), reason, message },
            { onSuccess: () => { setFrom(""); setTo(""); setMessage(""); } },
          );
        }}
      >
        {/* UI22-0: one range field (a single day is fine). */}
        <div className="grid gap-1.5 md:col-span-2">
          <span id="closure-dates" className="font-bold">
            Closed on
          </span>
          <DateRangeInput
            id="closure-dates-field"
            labelledBy="closure-dates"
            min={manilaToday()}
            from={from}
            to={to}
            onChange={(a, b) => {
              setFrom(a);
              setTo(b);
            }}
          />
        </div>
        <Field label="Why (kept private)">
          <Select value={reason} onChange={(e) => setReason(e.target.value as ClosureReason)}>
            <option value="holiday">Holiday</option>
            <option value="personal">Personal</option>
            <option value="repairs">Repairs</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Message for customers (optional)">
          <Input value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={plan.isPending}>
          Plan closure
        </Button>
      </form>
      {plan.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(plan.error, "The closure could not be planned.")}
        </p>
      )}
    </Card>
  );
}
