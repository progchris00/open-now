"use client";

/**
 * A7 Complaints and blocks (S4-12.2). Desktop: complaints beside the blocks.
 * UI3-8: one page header with status chips and counts (open first); each
 * complaint in words with its age and a link to the order.
 */
import { Ban } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type Complaint,
  useAdminComplaints,
  useBlockNumber,
  useBlocks,
  useResolveComplaint,
  useUnblock,
} from "@/api/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { PageHeader } from "@/features/admin/ui/PageHeader";
import { cn } from "@/lib/cn";

const TYPES: Record<string, string> = {
  wrong_item: "Wrong item",
  missing_item: "Something was missing",
  late: "Late delivery",
  rider: "About the rider",
  not_my_order: "Not my order",
  other: "Other problem",
};

/** "12 min ago", "3 h ago", "2 days ago". */
function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

type Filter = "open" | "resolved" | "all";

function ComplaintCard({ complaint, now }: { complaint: Complaint; now: number }) {
  const resolve = useResolveComplaint();
  const [resolution, setResolution] = useState("");
  const open = complaint.status === "open";
  return (
    <article className="grid gap-3 rounded-card border border-line bg-surface p-4 xl:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 className="text-heading">{TYPES[complaint.type] ?? complaint.type}</h3>
          <p className="text-sm text-muted">
            <Link href={`/admin/orders?id=${complaint.order}`} className="font-bold text-brand underline-offset-2 hover:underline">
              Order #{complaint.order}
            </Link>{" "}
            · <time dateTime={complaint.created_at}>{ago(complaint.created_at, now)}</time>
          </p>
        </div>
        <Badge tone={open ? "warning" : "good"} dot>
          {open ? "Open" : "Resolved"}
        </Badge>
      </div>
      <p className="rounded-control bg-canvas px-3 py-2">{complaint.details}</p>
      {complaint.status === "open" ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            resolve.mutate({ id: complaint.id, resolution: resolution.trim() });
          }}
        >
          <Field label="Resolution" className="flex-1">
            <Input required value={resolution} onChange={(e) => setResolution(e.target.value)} />
          </Field>
          <Button type="submit" size="sm" disabled={resolve.isPending}>
            Resolve
          </Button>
        </form>
      ) : (
        <p className="text-sm">
          <span className="text-label text-muted">Resolution: </span>
          {complaint.resolution}
        </p>
      )}
    </article>
  );
}

function Blocks() {
  const blocks = useBlocks();
  const blockNumber = useBlockNumber();
  const unblock = useUnblock();
  const [mobile, setMobile] = useState("");
  const [reason, setReason] = useState("");
  return (
    <Card className="grid gap-3 xl:sticky xl:top-24">
      <h2 className="flex items-center gap-2 text-heading">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-control bg-danger-soft text-danger">
          <Ban className="size-4" />
        </span>
        Blocked numbers
      </h2>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          blockNumber.mutate({ mobile: mobile.trim(), reason: reason.trim() });
        }}
      >
        <Field label="Number to block">
          <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </Field>
        <Field label="Why">
          <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {blockNumber.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(blockNumber.error, "The number could not be blocked.")}
          </p>
        )}
        <Button type="submit" variant="danger" disabled={blockNumber.isPending}>
          Block
        </Button>
      </form>
      <ul className="divide-y divide-line border-t border-line">
        {blocks.data?.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
            <span>
              {entry.mobile} · {entry.reason}
            </span>
            {entry.active ? (
              <Button size="sm" variant="secondary" onClick={() => unblock.mutate(entry.id)}>
                Unblock
              </Button>
            ) : (
              <span className="text-muted">Unblocked</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ComplaintsScreen() {
  const complaints = useAdminComplaints();
  const [filter, setFilter] = useState<Filter>("open");
  // Read the clock once, when the page opens, for the "3 h ago" ages.
  const [now] = useState(() => Date.now());
  const rows = complaints.data ?? [];
  const counts: Record<Filter, number> = {
    open: rows.filter((row) => row.status === "open").length,
    resolved: rows.filter((row) => row.status !== "open").length,
    all: rows.length,
  };
  const shown = rows.filter((row) => filter === "all" || (filter === "open" ? row.status === "open" : row.status !== "open"));

  return (
    <div className="grid gap-6">
      <PageHeader title={<span id="complaints-heading">Complaints</span>} description="What customers reported about their orders, and numbers blocked for abuse.">
        <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
          {(
            [
              ["open", "Open"],
              ["resolved", "Resolved"],
              ["all", "All"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-bold",
                filter === value ? "border-brand bg-brand text-surface" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              {label}
              {complaints.data && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    filter === value ? "bg-surface/20" : value === "open" && counts.open > 0 ? "bg-warning-soft text-warning" : "bg-canvas text-muted",
                  )}
                >
                  {counts[value]}
                </span>
              )}
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
        <section aria-labelledby="complaints-heading" className="grid gap-3">
          {complaints.isPending && <LoadingState skeleton />}
          {complaints.isError && <ErrorState message="Complaints could not be loaded." />}
          {complaints.data && shown.length === 0 && (
            <EmptyState title={filter === "open" ? "No open complaints." : "No complaints."}>
              {filter !== "all" && rows.length > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setFilter("all")}>
                  Show all complaints
                </Button>
              )}
            </EmptyState>
          )}
          {shown.map((complaint) => (
            <ComplaintCard key={complaint.id} complaint={complaint} now={now} />
          ))}
        </section>
        <Blocks />
      </div>
    </div>
  );
}
