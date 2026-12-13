"use client";

/**
 * UI7-3 The audit log, on its own page (was a tab in Settings). Every
 * recorded change, in words, filterable by kind of action and by date
 * (Manila), searchable, opening in a drawer with before → after and the
 * technical target.
 */
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AuditEntry, useAudit, useSettings } from "@/api/admin";
import { auditAction, describeKey, formatValue } from "@/features/admin/settings/catalog";

import { changedKeys, KINDS, ofKind } from "./words";
import { useOpenParam } from "../shell/useOpen";
import { Drawer } from "../ui/drawer";
import { Field, Select } from "../ui/field";
import { DateInput, DatePresets } from "@/components/ui/date-input";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";

const show = (value: unknown) =>
  value === undefined || value === null || value === "" ? "empty" : typeof value === "object" ? JSON.stringify(value) : String(value);
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const manilaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));

/** Is this moment inside [from, to] (YYYY-MM-DD, Manila, either end may be empty)? */
export function inRange(iso: string, from: string, to: string): boolean {
  const day = manilaDay(iso);
  return (!from || day >= from) && (!to || day <= to);
}

const who = (r: AuditEntry) => (r.who_phone ? formatPhone(r.who_phone) : r.who_label || "System");

export function AuditDesk() {
  const audit = useAudit("");
  // UI14-4: loads the server's setting labels, so changes read in its words.
  useSettings();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const [kind, setKind] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const id = Number(open?.match(/^audit-(\d+)$/)?.[1]) || null;

  let body: React.ReactNode;
  if (audit.isPending) body = <Skeleton label="Loading the audit log" lines={8} />;
  else if (audit.isError) body = <ErrorState message="The audit log could not be loaded." onRetry={() => void audit.refetch()} />;
  else {
    const rows = audit.data.filter((r) => ofKind(r.what, kind) && inRange(r.when, from, to));
    const columns: Column<AuditEntry>[] = [
      { key: "what", header: "What", cell: (r) => auditAction(r.what), sortBy: (r) => r.what },
      {
        key: "target",
        header: "On",
        cell: (r) => (r.what === "setting.value" ? describeKey(r.target_id).label : `${r.target_type} #${r.target_id}`),
      },
      { key: "who", header: "Who", cell: (r) => <span className="ad-num">{who(r)}</span>, sortBy: (r) => who(r) },
      { key: "when", header: "When", cell: (r) => when(r.when), sortBy: (r) => r.when },
    ];
    body = (
      <Table
        caption="Audit log"
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowLabel={(r) => `${auditAction(r.what)} by ${who(r)}`}
        onOpen={(r) => setOpen(`audit-${r.id}`)}
        openKey={id}
        searchText={(r) => `${r.what} ${r.target_type} ${r.target_id} ${r.who_label} ${r.who_phone ?? ""} ${describeKey(r.target_id).label}`}
        empty="Nothing recorded for these filters."
        initialQuery={params.get("q") ?? ""}
      />
    );
  }
  const entry = audit.data?.find((row) => row.id === id);

  return (
    <div className="grid gap-6">
      <PageHeader title="Audit log" description="Every change made in Openow: who did it, when, and what it was before and after.">
        <Field label="Kind">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="From">
          <DateInput tone="admin" value={from} max={to || undefined} rangeEnd={to} onChange={setFrom} />
        </Field>
        <Field label="To">
          <DateInput tone="admin" value={to} min={from || undefined} rangeStart={from} onChange={setTo} />
        </Field>
        <DatePresets
          tone="admin"
          className="self-end"
          onPick={([a, b]) => {
            setFrom(a);
            setTo(b);
          }}
        />
      </PageHeader>
      {body}
      {entry && (
        <Drawer title={auditAction(entry.what)} onClose={() => setOpen(null)}>
          <div className="grid gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ad-muted">Who</dt>
              <dd className="ad-num">{who(entry)}{entry.who_label && entry.who_phone ? ` (${entry.who_label})` : ""}</dd>
              <dt className="text-ad-muted">When</dt>
              <dd>{when(entry.when)}</dd>
              <dt className="text-ad-muted">Target</dt>
              <dd className="font-mono text-xs">
                {entry.target_type} #{entry.target_id}
              </dd>
            </dl>
            <table className="w-full">
              <caption className="sr-only">What changed</caption>
              <thead className="text-left text-sm text-ad-muted">
                <tr>
                  <th scope="col" className="py-1 pr-2">Field</th>
                  <th scope="col" className="py-1 pr-2">Before</th>
                  <th scope="col" className="py-1">After</th>
                </tr>
              </thead>
              <tbody>
                {changedKeys(entry.before, entry.after).map((row) => (
                  <tr key={row.key} className="border-t border-ad-line align-top">
                    <th scope="row" className="py-1.5 pr-2 text-left font-medium">{row.key}</th>
                    <td className="py-1.5 pr-2 break-all text-ad-red">
                      {entry.what === "setting.value" ? formatValue(entry.target_id, row.before) : show(row.before)}
                    </td>
                    <td className="py-1.5 break-all text-ad-green">
                      {entry.what === "setting.value" ? formatValue(entry.target_id, row.after) : show(row.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Drawer>
      )}
    </div>
  );
}

export { changedKeys, KINDS };
