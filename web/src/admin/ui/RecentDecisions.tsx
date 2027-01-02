"use client";

/**
 * UI42-3/4 The last few decisions of a kind, by whom and when, from the audit
 * log ("Kape Kalibo approved by Ana, 10:42 AM"), so a second admin sees what
 * was already done. History only: no "you are being recorded" note (UI19-3).
 */
import { History } from "lucide-react";
import { useState } from "react";

import { useAudit } from "@/api/admin";

import { whenLabel } from "../desk/Activity";
import { Button } from "./button";
import { Drawer } from "./drawer";
import { formatPhone } from "./phone";
import { Skeleton } from "./states";

type Entry = { id: number; what: string; target_id: string; target_label?: string | null; who_label?: string; when: string };

/** A name as given; a bare number reads as a phone (+63 917 000 0000). */
export const whoLabel = (label?: string) => (!label ? "someone" : /^\+?\d{10,}$/.test(label) ? formatPhone(label) : label);

type Props = {
  title: string;
  /** Audit action codes, e.g. ["shop.approved", "rider.approved"]. */
  what: string[];
  /** The words after the target, per code ("approved", "payment recorded"). */
  verb: Record<string, string>;
  empty: string;
  limit?: number;
};

/**
 * UI43-8: a quiet button in the page's top row; the list opens in the side
 * pane (docked from 1280 px) and loads only then. Never at the page's foot.
 */
export function RecentDecisions(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <History aria-hidden="true" className="size-4" />
        {props.title}
      </Button>
      {open && (
        <Drawer title={props.title} onClose={() => setOpen(false)}>
          <RecentList {...props} />
        </Drawer>
      )}
    </>
  );
}

function RecentList({ title, what, verb, empty, limit = 10 }: Props) {
  const audit = useAudit("", true, { what, limit });
  const [now] = useState(() => Date.now());
  const rows = (audit.data ?? []) as Entry[];
  if (audit.isPending) return <Skeleton label={`Loading ${title.toLowerCase()}`} lines={3} />;
  if (audit.isError) return <p className="text-ad-muted">Recent decisions could not be loaded.</p>;
  if (rows.length === 0) return <p className="text-ad-muted">{empty}</p>;
  return (
    <ol className="grid divide-y divide-ad-line">
      {rows.map((row) => (
        <li key={row.id} className="py-2.5">
          <span className="font-semibold">{row.target_label || `#${row.target_id}`}</span> {verb[row.what] ?? "changed"} by {whoLabel(row.who_label)},{" "}
          <time dateTime={row.when} className="ad-num text-ad-muted">
            {whenLabel(row.when, now).replace(/\u202f/g, " ")}
          </time>
        </li>
      ))}
    </ol>
  );
}
