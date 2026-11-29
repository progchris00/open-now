"use client";

/** A9 Audit log (S4-10.1): who changed what, with before and after. */
import { useState } from "react";

import { useAudit } from "@/api/admin";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

function short(value: unknown): string {
  return value === null || value === undefined ? "" : JSON.stringify(value);
}

export function AuditScreen() {
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState("");
  const audit = useAudit(target);

  return (
    <section aria-labelledby="audit-heading" className="grid gap-4">
      <h1 id="audit-heading" className="text-2xl font-bold">
        Audit log
      </h1>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setTarget(draft.trim());
        }}
      >
        <Field label="Order or record number" className="max-w-64">
          <Input value={draft} onChange={(event) => setDraft(event.target.value)} />
        </Field>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      {audit.isPending && <LoadingState />}
      {audit.isError && <ErrorState message="The audit log could not be loaded." />}
      {audit.data?.length === 0 && <EmptyState title="No entries." />}
      <ol className="grid gap-2">
        {audit.data?.map((entry) => (
          <li key={entry.id} className="rounded-card border border-line bg-surface p-3 text-sm">
            <p>
              <span className="font-bold">{entry.what}</span> · {entry.target_type} #
              {entry.target_id} · {entry.who_label || "system"} ·{" "}
              {new Date(entry.when).toLocaleString("en-PH")}
            </p>
            {(entry.before !== null || entry.after !== null) && (
              <p className="break-all text-muted">
                {short(entry.before)} → {short(entry.after)}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
