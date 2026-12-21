"use client";

/** C7a Report a problem with an order (S4-11.2). */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type Complaint, useReportProblem } from "@/api/support";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";

const TYPES: [Complaint["type"], string][] = [
  ["wrong_item", "Wrong item"],
  ["missing_item", "Something was missing"],
  ["late", "Very late"],
  ["rider", "Problem with the rider"],
  ["other", "Something else"],
];

export function ReportProblem({ orderId }: { orderId: number }) {
  const report = useReportProblem();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<Complaint["type"]>("missing_item");
  const [details, setDetails] = useState("");

  if (report.isSuccess) {
    return (
      <p className="rounded-control bg-brand-soft p-3 text-brand-strong">
        We got your report. Openow will contact you; cash refunds are handed back in
        person.
      </p>
    );
  }
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Report a problem
      </Button>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        report.mutate({ order: orderId, type, details: details.trim() });
      }}
    >
      <Field label="What went wrong">
        <Select value={type} onChange={(e) => setType(e.target.value as Complaint["type"])}>
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tell us more">
        <Textarea required rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </Field>
      {report.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(report.error, "Your report could not be sent.")}
        </p>
      )}
      <Button type="submit" disabled={report.isPending}>
        Send report
      </Button>
    </form>
  );
}
