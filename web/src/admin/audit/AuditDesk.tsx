"use client";

/**
 * UI7-3 The audit log, on its own page (was a tab in Settings). Every
 * recorded change, in words, filterable by kind of action and by date
 * (Manila), searchable, opening in a drawer with before → after and the
 * technical target. UI23-3: only the changes, in plain words (labels, ₱,
 * dates, Yes/No); ids and bookkeeping left out, secrets never shown; the
 * codes only under "Technical details". Kind is a Show list with counts.
 */
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import Link from "next/link";

import { type AuditEntry, useAdminTeam, useAudit, useAuditEntry, useSettings } from "@/api/admin";
import { describeKey, formatValue } from "@/features/admin/settings/catalog";

import { useDebounced } from "@/lib/use-debounced";

import { changedKeys, changeLine, codesMatching, KINDS, ofKind, phrase, visibleChanges } from "./words";
import { useOpenParam } from "../shell/useOpen";
import { Button } from "../ui/button";
import { Drawer } from "../ui/drawer";
import { Field, Input } from "../ui/field";
import { FilterRail, ShowFilter } from "../ui/tracker";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const manilaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));

/** Is this moment inside [from, to] (YYYY-MM-DD, Manila, either end may be empty)? */
export function inRange(iso: string, from: string, to: string): boolean {
  const day = manilaDay(iso);
  return (!from || day >= from) && (!to || day <= to);
}

const who = (r: AuditEntry) => (r.who_phone ? formatPhone(r.who_phone) : r.who_label || "System");

/** The action alone (for row labels and the drawer title). */
const phraseOnly = (r: AuditEntry) => phrase({ what: r.what, target_id: r.target_id });

/** Settings keep their own units; everything else goes through the plain-word helpers. */
function changesOf(r: AuditEntry) {
  if (r.what === "setting.value") {
    return [{ key: "value", label: describeKey(r.target_id).label, before: formatValue(r.target_id, r.before), after: formatValue(r.target_id, r.after) }];
  }
  return visibleChanges(r.before, r.after);
}

export function lineOf(r: AuditEntry): string {
  if (r.what === "setting.value") return `${formatValue(r.target_id, r.before)} → ${formatValue(r.target_id, r.after)}`;
  return changeLine(r.before, r.after);
}

const searchable = (r: AuditEntry) =>
  `${phrase(r)} ${lineOf(r)} ${r.who_label} ${r.who_phone ?? ""} ${r.target_label ?? ""} ${describeKey(r.target_id).label}`;

/** UI30-2: the newest 100 first; Show more adds 100, up to the API's 500. */
export const AUDIT_PAGE = 100;
const AUDIT_MAX = 500;

export function AuditDesk() {
  const [limit, setLimit] = useState(AUDIT_PAGE);
  // UI14-4: loads the server's setting labels, so changes read in its words.
  useSettings();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState(params.get("q") ?? "");
  // UI36-3: one admin's actions, from Admin team.
  const whoId = Number(params.get("who")) || undefined;
  const team = useAdminTeam(true);
  const whoName = whoId ? (team.data?.find((m) => m.id === whoId)?.name ?? "this admin") : null;
  // UI36-8: ?start=YYYY-MM-DD (from the weekly summary) opens on that day.
  const [from, setFrom] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get("start") ?? "") ? (params.get("start") as string) : "");
  const [to, setTo] = useState("");
  // UI31-1: a search (2+ letters) or dates ask the server, over the whole log.
  const term = useDebounced(q.trim(), 300);
  const serverSearch = term.length >= 2 || Boolean(from || to);
  const audit = useAudit("", false, {
    limit: limit + 1,
    ...(whoId ? { who: whoId } : {}),
    ...(term.length >= 2 ? { q: term.slice(0, 100), what: codesMatching(term) } : {}),
    ...(from ? { start: from } : {}),
    ...(to ? { end: to } : {}),
  });
  const id = Number(open?.match(/^audit-(\d+)$/)?.[1]) || null;

  let body: React.ReactNode;
  if (audit.isPending) body = <Skeleton label="Loading the audit log" lines={8} />;
  else if (audit.isError) body = <ErrorState message="The audit log could not be loaded." onRetry={() => void audit.refetch()} />;
  else {
    const needle = q.trim().toLowerCase();
    const rows = audit.data.slice(0, limit).filter(
      (r) => ofKind(r.what, kind) && (serverSearch || (inRange(r.when, from, to) && (!needle || searchable(r).toLowerCase().includes(needle)))),
    );
    const columns: Column<AuditEntry>[] = [
      {
        key: "what",
        header: "What changed",
        cell: (r) => {
          const line = lineOf(r);
          return (
            <span className="grid gap-0.5">
              <span className="font-semibold">{phrase(r)}</span>
              {line && <span className="line-clamp-2 text-sm text-ad-muted">{line}</span>}
            </span>
          );
        },
        sortBy: (r) => phrase(r),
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
        rowLabel={(r) => phraseOnly(r)}
        onOpen={(r) => setOpen(`audit-${r.id}`)}
        openKey={id}
        empty="Nothing recorded for these filters."
      />
    );
    const more = audit.data.length > limit;
    if (more || limit >= AUDIT_MAX)
      body = (
        <div className="grid gap-3">
          {body}
          <div className="flex flex-wrap items-center gap-3 text-sm text-ad-muted">
            {more && limit < AUDIT_MAX ? (
              <>
                <span>{serverSearch ? `Showing the first ${limit} matches.` : `Searching the newest ${limit} entries. Show more to search further.`}</span>
                <Button variant="secondary" size="sm" onClick={() => setLimit((n) => Math.min(n + AUDIT_PAGE, AUDIT_MAX))}>
                  Show more
                </Button>
              </>
            ) : (
              more && <span>Showing the newest {AUDIT_MAX}. Use dates to narrow.</span>
            )}
          </div>
        </div>
      );
  }
  const loaded = audit.data?.find((row) => row.id === id);
  // UI30-2: a link to an entry older than what's loaded fetches just that one.
  const single = useAuditEntry(audit.isSuccess && !loaded ? id : null);
  const entry = loaded ?? single.data?.find((row) => row.id === id);

  return (
    <div className="grid gap-6">
      <PageHeader title="Audit log" description="Every change made in Openow: who did it, when, and what it was before and after." />
      {whoName && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-ad-raised px-4 py-2 text-sm">
          <span>Showing only {whoName}&apos;s actions.</span>
          <Link href="/admin/audit" className="font-semibold text-ad-green underline underline-offset-2">
            Show everyone
          </Link>
        </p>
      )}
      <FilterRail
        filters={
          <ShowFilter
            label="Kind"
            value={kind}
            onChange={setKind}
            options={KINDS.map((k) => ({
              value: k.value,
              label: k.label,
              count: audit.data ? audit.data.filter((r) => ofKind(r.what, k.value) && inRange(r.when, from, to)).length : undefined,
            }))}
          />
        }
        search={<Input type="search" aria-label="Search the audit log" placeholder="Who, what or which shop" value={q} onChange={(e) => setQ(e.target.value)} />}
        active={from || to ? 1 : 0}
        onClear={() => {
          setFrom("");
          setTo("");
        }}
        bar={
          <>
            {/* UI22-0: one range field (presets inside); still two values. */}
            <Field label="Dates" className="w-full sm:w-72">
              <DateRangeInput
                tone="admin"
                from={from}
                to={to}
                onChange={(a, b) => {
                  setFrom(a);
                  setTo(b);
                }}
              />
            </Field>
          </>
        }
      >
        {body}
      </FilterRail>
      {entry && (
        <Drawer title={phraseOnly(entry)} onClose={() => setOpen(null)}>
          <div className="grid gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ad-muted">Who</dt>
              <dd className="ad-num">{who(entry)}{entry.who_label && entry.who_phone && entry.who_label.replace(/\D/g, "") !== entry.who_phone.replace(/\D/g, "") ? ` (${entry.who_label})` : ""}</dd>
              <dt className="text-ad-muted">When</dt>
              <dd>{when(entry.when)}</dd>
              {entry.target_label && (
                <>
                  <dt className="text-ad-muted">On</dt>
                  <dd>{entry.target_label}</dd>
                </>
              )}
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
                {changesOf(entry).map((row) => (
                  <tr key={row.key} className="border-t border-ad-line align-top">
                    <th scope="row" className="py-1.5 pr-2 text-left font-medium">
                      {row.label}
                    </th>
                    <td className="py-1.5 pr-2 break-words text-ad-red">{row.before}</td>
                    <td className="py-1.5 break-words text-ad-green">{row.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {changesOf(entry).length === 0 && <p className="text-sm text-ad-muted">Nothing to compare: this was an action, not an edit.</p>}
            <details className="rounded-lg border border-ad-line px-3 py-2 text-sm">
              <summary className="cursor-pointer font-semibold text-ad-muted">Technical details</summary>
              <p className="mt-2 font-mono text-xs">{entry.what}</p>
              <p className="font-mono text-xs">
                {entry.target_type} #{entry.target_id}
              </p>
            </details>
          </div>
        </Drawer>
      )}
      {id !== null && audit.isSuccess && !entry && single.isSuccess && (
        <Drawer title="Entry not found" onClose={() => setOpen(null)}>
          <p className="text-sm text-ad-muted">This entry is no longer available.</p>
        </Drawer>
      )}
    </div>
  );
}

export { changedKeys, KINDS };
