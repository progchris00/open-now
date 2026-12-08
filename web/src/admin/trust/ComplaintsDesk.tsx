"use client";

/**
 * UI4-8 Complaints and blocked numbers. Complaints: Open first (amber
 * count), Resolved, All, in the shared table; one opens in the drawer
 * (?open=complaint-5) to resolve it with a written resolution and, when the
 * customer was refunded, the refund flag (which takes back the order's
 * Balik Suki points). Blocked numbers: block with a reason, unblock with a
 * confirm.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type Complaint, useAdminComplaints, useBlockNumber, useBlocks, useResolveComplaint, useUnblock } from "@/api/support";

import { useOpenParam } from "../shell/useOpen";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Textarea } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";

export const TYPES: Record<string, string> = {
  wrong_item: "Wrong item",
  missing_item: "Something was missing",
  late: "Late delivery",
  rider: "About the rider",
  not_my_order: "Not my order",
  other: "Other problem",
};

type Tab = "open" | "resolved" | "all" | "blocks";

export function complaintKey(open: string | null): number | null {
  const match = open?.match(/^complaint-(\d+)$/);
  return match ? Number(match[1]) : null;
}

/** A Philippine mobile number: 09XXXXXXXXX or +639XXXXXXXXX. */
export function validMobile(value: string): boolean {
  return /^(\+63|0)9\d{9}$/.test(value.replace(/[\s-]/g, ""));
}

const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

function Resolve({ complaint, onDone }: { complaint: Complaint; onDone: () => void }) {
  const resolve = useResolveComplaint();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [resolution, setResolution] = useState("");
  const [refund, setRefund] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (resolve.isPending) return;
        const answer = await confirm({
          title: `Resolve the complaint on order #${complaint.order}?`,
          confirmLabel: "Resolve complaint",
          change: { before: "Open", after: refund ? "Resolved, refunded" : "Resolved" },
          body: refund ? "The order's Balik Suki points are taken back." : undefined,
        });
        if (!answer.ok) return;
        resolve.mutate(
          { id: complaint.id, resolution: resolution.trim(), refund },
          {
            onSuccess: () => {
              toast(`Complaint on order #${complaint.order} resolved`);
              onDone();
            },
          },
        );
      }}
    >
      <Field label="Resolution" hint="What you did. The customer and the audit log see this.">
        <Textarea required minLength={5} rows={3} maxLength={500} value={resolution} onChange={(e) => setResolution(e.target.value)} />
      </Field>
      <label className="flex min-h-9 items-start gap-2">
        <input type="checkbox" className="mt-1" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
        <span>
          The customer was refunded
          <span className="block text-sm text-ad-muted">Takes back the Balik Suki points of this order.</span>
        </span>
      </label>
      {resolve.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(resolve.error, "The complaint could not be resolved.")}
        </p>
      )}
      <Button type="submit" disabled={resolve.isPending || resolution.trim().length < 5}>
        {resolve.isPending ? "Resolving…" : "Resolve complaint"}
      </Button>
    </form>
  );
}

function Blocks() {
  const blocks = useBlocks();
  const block = useBlockNumber();
  const unblock = useUnblock();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [mobile, setMobile] = useState("");
  const [reason, setReason] = useState("");
  const mobileOk = validMobile(mobile);
  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      <form
        className="grid gap-3 rounded-xl border border-ad-line bg-ad-surface p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (block.isPending || !mobileOk) return;
          const answer = await confirm({
            title: `Block ${mobile.trim()}?`,
            body: "This number can't sign in or order until it is unblocked.",
            confirmLabel: "Block number",
            danger: true,
          });
          if (!answer.ok) return;
          block.mutate(
            { mobile: mobile.trim(), reason: reason.trim() },
            {
              onSuccess: () => {
                toast(`${mobile.trim()} blocked`);
                setMobile("");
                setReason("");
              },
            },
          );
        }}
      >
        <h2 className="font-bold">Block a number</h2>
        <Field label="Mobile number" error={mobile && !mobileOk ? "A mobile number like 09171234567." : null}>
          <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </Field>
        <Field label="Why">
          <Input required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {block.isError && (
          <p role="alert" className="text-ad-red">
            {errorMessage(block.error, "The number could not be blocked.")}
          </p>
        )}
        <Button type="submit" variant="danger" disabled={block.isPending || !mobileOk || reason.trim().length < 3}>
          Block number
        </Button>
      </form>
      {blocks.isPending ? (
        <Skeleton label="Loading blocked numbers" />
      ) : blocks.isError ? (
        <ErrorState message="Blocked numbers could not be loaded." onRetry={() => void blocks.refetch()} />
      ) : (
        <Table
          caption="Blocked numbers"
          rows={blocks.data}
          rowKey={(b) => b.id}
          rowLabel={(b) => b.mobile}
          searchText={(b) => `${b.mobile} ${b.reason}`}
          empty="No numbers are blocked."
          columns={[
            { key: "mobile", header: "Number", cell: (b) => <span className="ad-num">{b.mobile}</span> },
            { key: "reason", header: "Why", cell: (b) => b.reason },
            { key: "when", header: "Since", cell: (b) => when(b.created_at), wide: true, sortBy: (b) => b.created_at },
            {
              key: "state",
              header: "State",
              cell: (b) =>
                b.active ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={unblock.isPending}
                    onClick={async () => {
                      const answer = await confirm({
                        title: `Unblock ${b.mobile}?`,
                        confirmLabel: "Unblock",
                        change: { before: "Blocked", after: "Can sign in" },
                      });
                      if (answer.ok) unblock.mutate(b.id, { onSuccess: () => toast(`${b.mobile} unblocked`) });
                    }}
                  >
                    Unblock
                  </Button>
                ) : (
                  <Badge>Unblocked</Badge>
                ),
            },
          ]}
        />
      )}
    </div>
  );
}

export function ComplaintsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const complaints = useAdminComplaints();
  const raw = params.get("tab");
  const tab: Tab = raw === "resolved" || raw === "all" || raw === "blocks" ? raw : "open";
  const rows = complaints.data ?? [];
  const openCount = rows.filter((r) => r.status === "open").length;
  const shown = rows.filter((r) => tab === "all" || (tab === "open" ? r.status === "open" : r.status !== "open"));
  const openId = complaintKey(open);
  const chosen = rows.find((r) => r.id === openId);
  const now = complaints.dataUpdatedAt;

  const columns: Column<Complaint>[] = [
    { key: "type", header: "Complaint", cell: (c) => TYPES[c.type] ?? c.type, sortBy: (c) => c.type },
    { key: "order", header: "Order", cell: (c) => `#${c.order}`, sortBy: (c) => c.order },
    { key: "details", header: "What they said", cell: (c) => <span className="line-clamp-2">{c.details}</span>, wide: true },
    {
      key: "age",
      header: "Reported",
      cell: (c) => {
        const hours = Math.floor((now - new Date(c.created_at).getTime()) / 3_600_000);
        return (
          <span className={c.status === "open" && hours >= 24 ? "font-semibold text-ad-amber-ink" : undefined}>{when(c.created_at)}</span>
        );
      },
      sortBy: (c) => c.created_at,
    },
    { key: "state", header: "State", cell: (c) => <Badge tone={c.status === "open" ? "amber" : "green"}>{c.status === "open" ? "Open" : "Resolved"}</Badge> },
  ];

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-[30px] leading-tight font-bold">Complaints</h1>
        <p className="text-ad-muted">What customers reported about their orders, and numbers blocked for abuse.</p>
      </header>
      <Tabs
        label="Complaints"
        value={tab}
        onChange={(next) => router.replace(`${pathname}?tab=${next}`, { scroll: false })}
        tabs={[
          { value: "open", label: "Open", count: openCount },
          { value: "resolved", label: "Resolved" },
          { value: "all", label: "All" },
          { value: "blocks", label: "Blocked numbers" },
        ]}
      />
      {tab === "blocks" ? (
        <Blocks />
      ) : complaints.isPending ? (
        <Skeleton label="Loading complaints" lines={5} />
      ) : complaints.isError ? (
        <ErrorState message="Complaints could not be loaded." onRetry={() => void complaints.refetch()} />
      ) : (
        <Table
          caption="Complaints"
          rows={shown}
          columns={columns}
          rowKey={(c) => c.id}
          rowLabel={(c) => `Complaint on order #${c.order}`}
          onOpen={(c) => setOpen(`complaint-${c.id}`)}
          openKey={openId}
          searchText={(c) => `${c.order} ${c.details} ${TYPES[c.type] ?? ""}`}
          empty={tab === "open" ? "No open complaints." : "No complaints."}
        />
      )}
      {chosen && (
        <Drawer title={TYPES[chosen.type] ?? "Complaint"} onClose={() => setOpen(null)}>
          <div className="grid gap-5">
            <p className="text-ad-muted">
              <Link href={`/admin/orders?open=order-${chosen.order}`} className="font-semibold text-ad-blue hover:underline">
                Order #{chosen.order}
              </Link>
              , reported {when(chosen.created_at)}
            </p>
            <blockquote className="rounded-xl bg-ad-raised px-4 py-3">{chosen.details}</blockquote>
            {chosen.status === "open" ? (
              <Resolve key={chosen.id} complaint={chosen} onDone={() => setOpen(null)} />
            ) : (
              <div className="grid gap-1">
                <Badge tone="green" className="justify-self-start">
                  Resolved
                </Badge>
                <p>{chosen.resolution}</p>
              </div>
            )}
          </div>
        </Drawer>
      )}
    </div>
  );
}
