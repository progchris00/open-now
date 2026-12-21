"use client";

/** C7b "I didn't place this order" (S4-11.2), from the number that was texted. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { useReportNotMine } from "@/api/support";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";

export function NotMineForm() {
  const report = useReportNotMine();
  const [order, setOrder] = useState("");
  const [mobile, setMobile] = useState("");
  const [details, setDetails] = useState("");

  return (
    <Card className="mx-auto grid w-full max-w-lg gap-4">
      <h1 className="text-2xl font-bold">I didn&apos;t place this order</h1>
      {report.isSuccess ? (
        <p className="text-brand">Thank you. Openow will look into it before anything else happens.</p>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            report.mutate({ order: Number(order), mobile: mobile.trim(), details: details.trim() });
          }}
        >
          <Field label="Order number from the text">
            <Input required inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
          </Field>
          <Field label="Your mobile number">
            <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </Field>
          <Field label="Anything else (optional)">
            <Textarea rows={2} value={details} onChange={(e) => setDetails(e.target.value)} />
          </Field>
          {report.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(report.error, "Your report could not be sent.")}
            </p>
          )}
          <Button type="submit" disabled={report.isPending}>
            Report it
          </Button>
        </form>
      )}
    </Card>
  );
}
