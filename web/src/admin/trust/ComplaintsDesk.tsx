"use client";

/**
 * UI4-8 Complaints and blocked numbers. Complaints: Open first (amber
 * count), Resolved, All, in the shared table; one opens in the drawer
 * (?open=complaint-5) to resolve it with a written resolution and, when the
 * customer was refunded, the refund flag (which takes back the order's
 * Balik Suki points). Blocked numbers: block with a reason, unblock with a
 * confirm. UI23-1: tiles, the lists and the complaint types as Show lists
 * on the left (true counts from the server), search and dates above.
 */
import { Ban, CircleCheck, Inbox, List } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { pickTiles, usePageView } from "@/api/admin";
import { errorMessage } from "@/api/client";
import {
  type AdminComplaint as Complaint,
  useAdminComplaints,
  useComplaintSummary,
  useBlockNumber,
  useBlocks,
  useResolveComplaint,
  useUnblock,
} from "@/api/support";

import { useOpenParam } from "../shell/useOpen";
import { Badge } from "../ui/badge";
import { BulkBar, type BulkResult, BulkSummary, runBulk, usePicked } from "../ui/bulk";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { RecentDecisions } from "../ui/RecentDecisions";
import { Field, Input, Textarea } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { SavedViews } from "../ui/SavedViews";
import { Can, useCan } from "../shell/useRole";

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
      <Field label="Resolution" hint="What you did. The customer sees this.">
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
      <Button type="submit" disabled={resolve.isPending || resolution.trim().length < 5} busy={resolve.isPending}>
        {resolve.isPending ? "Resolving…" : "Resolve complaint"}
      </Button>
    </form>
  );
}

function Blocks() {
  const blocks = useBlocks();
  const block = useBlockNumber();
  const unblock = useUnblock();
  // UI32-1: only Full admins block or unblock numbers.
  const canChange = useCan("trust");
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [mobile, setMobile] = useState("");
  const [reason, setReason] = useState("");
  const mobileOk = validMobile(mobile);
  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      {canChange && (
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
          <Button type="submit" variant="danger" disabled={block.isPending || !mobileOk || reason.trim().length < 3} busy={block.isPending}>
            Block number
          </Button>
        </form>
      )}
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
                b.active && canChange ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={unblock.isPending}
                    busy={unblock.isPending}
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

/** "3 h", "2 d": how long a complaint has waited. */
export function age(created: string, now: number): string {
  const hours = Math.max(0, Math.floor((now - new Date(created).getTime()) / 3_600_000));
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}

/** UI31-5: resolve the picked complaints with one note. */
function BulkResolve({
  rows,
  pick,
  bulk,
  setBulk,
}: {
  rows: Complaint[];
  pick: ReturnType<typeof usePicked>;
  bulk: BulkResult<number> | null;
  setBulk: (result: BulkResult<number> | null) => void;
}) {
  const resolve = useResolveComplaint();
  const confirm = useAdminConfirm();
  const order = (id: number) => rows.find((r) => r.id === id)?.order ?? id;
  const resolvePicked = async () => {
    const ids = pick.picked;
    const answer = await confirm({
      title: `Mark ${ids.length} complaints resolved?`,
      body:
        ids
          .slice(0, 5)
          .map((id) => `#${order(id)}`)
          .join(", ") + (ids.length > 5 ? `, and ${ids.length - 5} more` : ""),
      confirmLabel: `Mark ${ids.length} resolved`,
      note: { label: "Note for all of them (what was done)", min: 5 },
    });
    if (!answer.ok || !answer.reason) return;
    const resolution = answer.reason;
    const result = await runBulk(ids, (id) => resolve.mutateAsync({ id, resolution }));
    setBulk(result);
    pick.setPicked(result.failed.map((f) => f.item));
  };
  return (
    <BulkBar
      count={pick.picked.length}
      onClear={() => {
        pick.clear();
        setBulk(null);
      }}
      summary={bulk && <BulkSummary result={bulk} verb="resolved" name={(id) => `Order #${order(id)}`} />}
    >
      <Button size="sm" onClick={() => void resolvePicked()}>
        Mark {pick.picked.length} resolved
      </Button>
    </BulkBar>
  );
}

export function ComplaintsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const complaints = useAdminComplaints();
  const summary = useComplaintSummary();
  const pick = usePicked();
  const canResolve = useCan("complaints");
  const [bulk, setBulk] = useState<BulkResult<number> | null>(null);
  const s = summary.data;
  // UI23-5: no ?tab= → this admin's saved list; their order and blocked-numbers choice.
  const view = usePageView("complaints");
  const raw = params.get("tab") ?? view?.list ?? "open";
  const tab: Tab = raw === "resolved" || raw === "all" || raw === "blocks" ? raw : "open";
  const showBlocks = view?.show_blocks !== false || tab === "blocks";
  const newestFirst = view?.order === "newest";
  const rawType = params.get("type") ?? "";
  const type = rawType in TYPES ? rawType : "";
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const go = (changes: Record<string, string>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    query.delete("open");
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  const rows = complaints.data ?? [];
  const needle = q.trim().toLowerCase().replace(/^#/, "");
  const digits = needle.replace(/\D/g, "");
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const shown = [...rows]
    .sort((a, b) => (newestFirst ? b.created_at.localeCompare(a.created_at) : 0))
    .filter((r) => tab === "all" || (tab === "open" ? r.status === "open" : r.status !== "open"))
    .filter((r) => !type || r.type === type)
    .filter((r) => (!from || day(r.created_at) >= from) && (!to || day(r.created_at) <= to))
    .filter(
      (r) =>
        !needle ||
        String(r.order) === needle ||
        r.shop_name.toLowerCase().includes(needle) ||
        r.details.toLowerCase().includes(needle) ||
        (digits.length >= 4 && (r.reporter_mobile ?? "").replace(/\D/g, "").slice(-10).includes(digits.slice(-10))),
    );
  const openId = complaintKey(open);
  const chosen = rows.find((r) => r.id === openId);
  const now = complaints.dataUpdatedAt;

  const columns: Column<Complaint>[] = [
    { key: "type", header: "Complaint", cell: (c) => TYPES[c.type] ?? c.type, sortBy: (c) => c.type },
    { key: "shop", header: "Shop", cell: (c) => c.shop_name || "—", sortBy: (c) => c.shop_name },
    { key: "order", header: "Order", cell: (c) => `#${c.order}`, sortBy: (c) => c.order },
    { key: "details", header: "What they said", cell: (c) => <span className="line-clamp-2">{c.details}</span>, wide: true },
    {
      key: "age",
      header: "Waiting",
      cell: (c) =>
        c.status === "open" ? (
          <Badge tone={now - new Date(c.created_at).getTime() >= 86_400_000 ? "amber" : "neutral"}>{age(c.created_at, now)}</Badge>
        ) : (
          <span className="text-sm text-ad-muted">{when(c.created_at)}</span>
        ),
      sortBy: (c) => c.created_at,
    },
    { key: "state", header: "State", cell: (c) => <Badge tone={c.status === "open" ? "amber" : "green"}>{c.status === "open" ? "Open" : "Resolved"}</Badge> },
    // UI31-5: pick open complaints to resolve together.
    {
      key: "pick",
      header: "Pick",
      cell: (c) =>
        c.status === "open" && canResolve ? (
          <input
            type="checkbox"
            aria-label={`Pick complaint on order #${c.order}`}
            checked={pick.has(c.id)}
            onChange={() => pick.toggle(c.id)}
            className="size-4 accent-ad-green"
          />
        ) : null,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={<>Complaints</>}
        description={<>What customers reported about their orders, and numbers blocked for abuse.</>}
        actions={
          <RecentDecisions title="Resolved recently" what={["complaint.resolved"]} verb={{ "complaint.resolved": "resolved" }} empty="Nothing resolved yet." />
        }
      />
      <StatTiles
        label="Complaints at a glance"
        loading={summary.isPending}
        tiles={pickTiles(
          [
            { key: "open", label: "Open now", value: s?.open ?? "–", tone: s && s.open > 0 ? "amber" : "plain" },
            { key: "old", label: "Older than 24 h", value: s?.older_than_day ?? "–", tone: s && s.older_than_day > 0 ? "amber" : "plain" },
            { key: "week", label: "Resolved this week", value: s?.resolved_week ?? "–" },
            {
              key: "took",
              label: "Time to resolve",
              value: s ? (s.avg_resolve_hours === null ? "No data" : `${s.avg_resolve_hours} h`) : "–",
              sub: "average this month",
            },
            { key: "blocked", label: "Blocked numbers", value: s?.blocked ?? "–" },
          ],
          view?.tiles,
        )}
      />
      {summary.isError && <ErrorState message="The totals could not be loaded." onRetry={() => void summary.refetch()} />}
      <FilterRail
        actions={<SavedViews page="complaints" />}
        filters={
          <>
            <ShowFilter
              value={tab}
              onChange={(next) => go({ tab: next })}
              options={[
                { value: "open", label: "Open", icon: Inbox, count: s?.open },
                { value: "resolved", label: "Resolved", icon: CircleCheck, count: s?.resolved },
                { value: "all", label: "All", icon: List, count: s?.all },
                ...(showBlocks ? [{ value: "blocks", label: "Blocked numbers", icon: Ban, count: s?.blocked }] : []),
              ]}
            />
            {tab !== "blocks" && (
              <ShowFilter
                label="Type"
                value={type}
                onChange={(next) => go({ type: next })}
                options={[
                  { value: "", label: "Every type" },
                  ...Object.entries(TYPES).map(([value, label]) => ({ value, label, count: tab === "open" ? (s?.by_type[value] ?? 0) : undefined })),
                ]}
              />
            )}
          </>
        }
        search={
          tab === "blocks" ? undefined : (
            <Input type="search" aria-label="Find a complaint" placeholder="Order #, shop, phone or words" value={q} onChange={(e) => setQ(e.target.value)} />
          )
        }
        active={from || to ? 1 : 0}
        onClear={() => {
          setFrom("");
          setTo("");
        }}
        bar={
          tab === "blocks" ? undefined : (
            <>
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
          )
        }
      >
        {tab === "blocks" ? (
          <Blocks />
        ) : complaints.isPending ? (
          <Skeleton label="Loading complaints" lines={5} />
        ) : complaints.isError ? (
          <ErrorState message="Complaints could not be loaded." onRetry={() => void complaints.refetch()} />
        ) : (
          <Table
            caption="Complaints"
            prefKey="complaints"
            rows={shown}
            columns={columns}
            rowKey={(c) => c.id}
            rowLabel={(c) => `Complaint on order #${c.order}`}
            onOpen={(c) => setOpen(`complaint-${c.id}`)}
            openKey={openId}
            empty={needle || type || from ? "No complaints match." : tab === "open" ? "No open complaints." : "No complaints."}
          />
        )}
      </FilterRail>
      {canResolve && (pick.picked.length > 0 || bulk) && <BulkResolve rows={rows} pick={pick} bulk={bulk} setBulk={setBulk} />}
      {chosen && (
        <Drawer title={TYPES[chosen.type] ?? "Complaint"} onClose={() => setOpen(null)}>
          <div className="grid gap-5">
            <p className="text-ad-muted">
              <Link href={`/admin/orders?open=order-${chosen.order}`} className="font-semibold text-ad-blue hover:underline">
                Order #{chosen.order}
              </Link>
              {chosen.shop_name ? `, ${chosen.shop_name}` : ""}, reported {when(chosen.created_at)}
            </p>
            {rows.filter((r) => r.id !== chosen.id && r.shop_id === chosen.shop_id).length > 0 && (
              <p className="text-sm text-ad-muted">
                Other complaints about this shop: {rows.filter((r) => r.id !== chosen.id && r.shop_id === chosen.shop_id).length}
              </p>
            )}
            <blockquote className="rounded-xl bg-ad-raised px-4 py-3">{chosen.details}</blockquote>
            {chosen.status === "open" ? (
              <Can cap="complaints">
                <Resolve key={chosen.id} complaint={chosen} onDone={() => setOpen(null)} />
              </Can>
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
