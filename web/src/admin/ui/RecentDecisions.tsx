"use client";

/**
 * UI42-3/4 The last few decisions of a kind, by whom and when, from the audit
 * log ("Kape Kalibo approved by Ana, 10:42 AM"), so a second admin sees what
 * was already done. History only: no "you are being recorded" note (UI19-3).
 */
import { useId, useState } from "react";

import { useAudit } from "@/api/admin";

import { whenLabel } from "../desk/Activity";
import { formatPhone } from "./phone";
import { Skeleton } from "./states";

type Entry = { id: number; what: string; target_id: string; target_label?: string | null; who_label?: string; when: string };

/** A name as given; a bare number reads as a phone (+63 917 000 0000). */
export const whoLabel = (label?: string) => (!label ? "someone" : /^\+?\d{10,}$/.test(label) ? formatPhone(label) : label);

export function RecentDecisions({
  title,
  what,
  verb,
  empty,
  limit = 6,
}: {
  title: string;
  /** Audit action codes, e.g. ["shop.approved", "rider.approved"]. */
  what: string[];
  /** The words after the target, per code ("approved", "payment recorded"). */
  verb: Record<string, string>;
  empty: string;
  limit?: number;
}) {
  const id = useId();
  const audit = useAudit("", true, { what, limit });
  const [now] = useState(() => Date.now());
  const rows = (audit.data ?? []) as Entry[];
  return (
    <section aria-labelledby={id} className="grid content-start gap-2 rounded-xl border border-ad-line bg-ad-surface p-4">
      <h2 id={id} className="text-[17px] font-bold">
        {title}
      </h2>
      {audit.isPending ? (
        <Skeleton label={`Loading ${title.toLowerCase()}`} lines={2} />
      ) : audit.isError ? (
        <p className="text-ad-muted">Recent decisions could not be loaded.</p>
      ) : rows.length === 0 ? (
        <p className="text-ad-muted">{empty}</p>
      ) : (
        <ol className="grid divide-y divide-ad-line">
          {rows.map((row) => (
            <li key={row.id} className="py-2">
              <span className="font-semibold">{row.target_label || `#${row.target_id}`}</span> {verb[row.what] ?? "changed"} by{" "}
              {whoLabel(row.who_label)},{" "}
              <time dateTime={row.when} className="ad-num text-ad-muted">
                {whenLabel(row.when, now).replace(/\u202f/g, " ")}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
