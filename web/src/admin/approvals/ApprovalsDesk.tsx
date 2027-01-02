"use client";

/**
 * UI4-5 Approvals. A queue on the left and the chosen applicant on the
 * right, documents beside the details. Tabs: Shops waiting, Riders waiting,
 * Payment QRs (every shop is on the Shops page). j / k move through the queue; after a decision
 * the next one opens. The chosen one lives in the URL (?open=shop-3).
 */
import { Bike, QrCode, Store } from "lucide-react";
import { Check, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import {
  type AdminRider,
  type AdminShop,
  idPhotoUrl,
  riderPhotoUrl,
  useAdminRiders,
  useAdminShops,
  useApproveRider,
  useApproveShop,
  usePendingPaymentQrs,
  useSetRiderStatus,
  useSetShopStatus,
  useSettings,
} from "@/api/admin";
import { sendToParty } from "@/api/inbox";
import { errorMessage } from "@/api/client";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { PaymentQrApprovals } from "@/features/admin/PaymentQrApprovals";
import { ShopDocuments } from "@/features/admin/ShopDocuments";
import { StaffPanel } from "@/features/admin/StaffPanel";
import { cn } from "@/lib/cn";

import { useOpenParam } from "../shell/useOpen";
import { Can, useCan } from "../shell/useRole";
import { Badge, type Tone } from "../ui/badge";
import { BulkBar, type BulkResult, BulkSummary, runBulk, usePicked } from "../ui/bulk";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { RESTORED_REASON } from "../ui/restore";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { MessageButton } from "../messages/MessageButton";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { RecentDecisions } from "../ui/RecentDecisions";

type Tab = "shops" | "riders" | "qrs";

const SHOP_STATUS: Record<string, [string, Tone]> = {
  pending: ["Waiting", "amber"],
  approved: ["Approved", "green"],
  paused: ["Paused", "amber"],
  disabled: ["Disabled", "red"],
};

export const STATUS_REASONS = ["Unpaid bill", "Documents expired", "Customer complaints", "Owner asked to pause", "Other"];

/** UI5-1: why an applicant is turned down (sent with the audit entry). */
export const REJECT_REASONS = ["ID photo unreadable or not valid", "Outside our areas", "Duplicate sign-up", "Failed orientation", "Other"];

export const CHECKS = [
  ["has_license", "License photo"],
  ["has_selfie", "Selfie"],
  ["orientation_done", "Orientation"],
] as const;

export function missingFor(rider: AdminRider): string[] {
  return CHECKS.filter(([key]) => !rider[key]).map(([, label]) => label.toLowerCase());
}

type Item = { key: string; title: string; detail: string; since: string; missing: number };
const idOf = (key: string) => Number(key.split("-")[1]);

/** UI16-4: how long something has waited, in words ("5 h", "3 days"). */
export function waited(iso: string, now = Date.now()): { text: string; days: number } {
  const ms = Math.max(0, now - new Date(iso).getTime());
  const hours = Math.floor(ms / 3_600_000);
  const days = ms / 86_400_000;
  if (hours < 24) return { text: hours < 1 ? "just now" : `${hours} h`, days };
  const whole = Math.floor(days);
  return { text: `${whole} ${whole === 1 ? "day" : "days"}`, days };
}

const SHOP_ASKS = [
  "Please upload a clear photo of a valid ID.",
  "Please move your map pin to your shop's entrance.",
  "Please upload your business permit or barangay clearance.",
  "Please check your shop name and category.",
];
const RIDER_ASKS = [
  "Please upload a clear photo of your driver's license.",
  "Please take a new selfie in good light.",
  "Please finish the orientation video in the app.",
];

/** UI16-4: send the applicant a message asking for what's missing. */
function AskForMore({ party, name, asks }: { party: { shop?: number; rider?: number }; name: string; asks: string[] }) {
  const confirm = useAdminConfirm();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        const answer = await confirm({
          title: `Ask ${name} for more?`,
          body: "They get it in Openow support, with a notification.",
          confirmLabel: "Send message",
          reasons: asks,
        });
        if (!answer.ok || !answer.reason) return;
        try {
          await sendToParty(party, answer.reason);
          toast(`Message sent to ${name}.`);
        } catch (error) {
          toast(errorMessage(error, "The message could not be sent."));
        }
      }}
    >
      Ask for more
    </Button>
  );
}

/** UI16-4: the decision bar sticks to the bottom of the detail. */
function DecisionBar({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div
      role="region"
      aria-label="Decision"
      className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap items-center gap-3 rounded-b-xl border-t border-ad-line bg-ad-surface px-5 py-3"
    >
      {children}
      {note && <p className="text-sm text-ad-muted">{note}</p>}
    </div>
  );
}

/** The next key after `current`, wrapping; null when the list is empty. */
export function step(keys: string[], current: string | null, by: 1 | -1): string | null {
  if (keys.length === 0) return null;
  const index = current ? keys.indexOf(current) : -1;
  if (index === -1) return keys[0];
  return keys[(index + by + keys.length) % keys.length];
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ad-muted">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function NoFile({ label }: { label: string }) {
  return <p className="grid h-40 place-items-center rounded-xl border border-dashed border-ad-field bg-ad-raised p-3 text-center text-ad-muted">{label}</p>;
}

/** UI15-6: pause, disable or restore a shop (Approvals and the shop's page). */
export function ShopStatusActions({ shop }: { shop: Pick<AdminShop, "id" | "name" | "status"> }) {
  const setStatus = useSetShopStatus();
  const adminConfirm = useAdminConfirm();
  const toast = useToast();
  const waiting = shop.status === "pending";
  const [label] = SHOP_STATUS[shop.status ?? "pending"] ?? [shop.status ?? "", "neutral"];
  // UI58: back from a pause is "Unpause"; back from disabled is "Restore".
  const back = shop.status === "paused" ? "Unpause" : "Restore";
  const changeStatus = async (status: "paused" | "disabled" | "approved") => {
    const words = { paused: "Pause", disabled: "Disable", approved: back }[status];
    if (status === "approved") {
      const ok = await adminConfirm({
        title: `${back} ${shop.name}?`,
        body: "Customers can see the shop and order again.",
        confirmLabel: `${back} shop`,
        change: { before: label, after: SHOP_STATUS.approved[0] },
      });
      if (!ok.ok) return;
      setStatus.mutate(
        { id: shop.id, body: { status, reason: RESTORED_REASON } },
        { onSuccess: () => toast(`${shop.name}: ${SHOP_STATUS.approved[0].toLowerCase()}`) },
      );
      return;
    }
    const answer = await adminConfirm({
      title: `${words} ${shop.name}?`,
      confirmLabel: `${words} shop`,
      danger: true,
      change: { before: label, after: SHOP_STATUS[status][0] },
      reasons: STATUS_REASONS,
    });
    if (!answer.ok || !answer.reason) return;
    setStatus.mutate(
      { id: shop.id, body: { status, reason: answer.reason } },
      { onSuccess: () => toast(`${shop.name}: ${SHOP_STATUS[status][0].toLowerCase()}`) },
    );
  };
  return (
    <>
      {shop.status !== "paused" && (
        <Button variant="secondary" onClick={() => void changeStatus("paused")}>
          Pause
        </Button>
      )}
      {!waiting && shop.status !== "disabled" && (
        <Button variant="secondary" onClick={() => void changeStatus("disabled")}>
          Disable
        </Button>
      )}
      {(shop.status === "paused" || shop.status === "disabled") && (
        <Button variant="secondary" onClick={() => void changeStatus("approved")}>
          {back}
        </Button>
      )}
    </>
  );
}

/** UI42-3: the last approvals, by whom and when (from the audit log), so a second admin sees what was decided. */
function ShopDetail({ shop, onDecided }: { shop: AdminShop; onDecided: () => void }) {
  const approve = useApproveShop();
  const setStatus = useSetShopStatus();
  const adminConfirm = useAdminConfirm();
  const toast = useToast();
  const waiting = shop.status === "pending";
  const [label, tone] = SHOP_STATUS[shop.status ?? "pending"] ?? [shop.status ?? "", "neutral"];

  return (
    <article aria-labelledby={`shop-${shop.id}`} className="grid gap-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 id={`shop-${shop.id}`} className="text-[24px] font-bold">
            {shop.name}
          </h2>
          {shop.pending_name && <p className="text-ad-muted">Asked to rename to “{shop.pending_name}”</p>}
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={tone}>{label}</Badge>
          <MessageButton party={{ shop: shop.id }} name={shop.name} />
        </span>
      </header>
      <ul aria-label="Checklist" className="grid gap-1 rounded-xl bg-ad-raised p-3">
        <li className={cn("flex items-center gap-2", !shop.has_id_photo && "font-semibold text-ad-amber-ink")}>
          {shop.has_id_photo ? <Check aria-hidden="true" className="size-4 text-ad-green" /> : <X aria-hidden="true" className="size-4" />}
          Valid ID photo {shop.has_id_photo ? "done" : "missing"}
        </li>
        <li className="flex items-center gap-2">
          <Check aria-hidden="true" className="size-4 text-ad-green" /> Shop details and map pin given
        </li>
      </ul>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Documents" className="grid content-start gap-2">
          {shop.has_id_photo ? (
            <DocumentViewer documents={[{ src: idPhotoUrl(shop.id), label: `Valid ID of ${shop.name}` }]} thumbClassName="h-40 w-full" />
          ) : (
            <NoFile label="No ID photo yet. Approving needs one." />
          )}
        </section>
        <Facts
          rows={[
            ["Category", shop.category],
            ["Area", `${shop.area_name}, ${shop.barangay}`],
            ...(shop.landmark ? ([["Landmark", shop.landmark]] as [string, string][]) : []),
            [
              "Owner",
              <a key="tel" href={`tel:${shop.owner_mobile}`} className="text-ad-blue underline-offset-2 hover:underline">
                {shop.owner_mobile}
              </a>,
            ],
            ["Delivery", shop.uses_own_rider ? "Own rider" : "Openow riders"],
          ]}
        />
      </div>
      {(approve.isError || setStatus.isError) && (
        <p role="alert" className="text-ad-red">
          {errorMessage(approve.error ?? setStatus.error, "The change could not be saved.")}
        </p>
      )}

      <ShopDocuments shop={shop} />
      {!waiting && (
        <details className="rounded-xl border border-ad-line p-3">
          <summary className="cursor-pointer font-semibold">Staff</summary>
          <div className="pt-3">
            <StaffPanel shopId={shop.id} shopName={shop.name} />
          </div>
        </details>
      )}
      <Can cap="approvals">
        <DecisionBar note={waiting && !shop.has_id_photo ? "Needs: ID photo" : undefined}>
          {waiting && (
            <Button
              disabled={!shop.has_id_photo || approve.isPending}
              onClick={async () => {
                const answer = await adminConfirm({
                  title: `Approve ${shop.name}?`,
                  body: "The shop goes live for customers in its area.",
                  confirmLabel: "Approve shop",
                  change: { before: "Waiting", after: "Approved" },
                });
                if (!answer.ok) return;
                approve.mutate(shop.id, {
                  onSuccess: () => {
                    toast(`${shop.name} approved`);
                    onDecided();
                  },
                });
              }}
            >
              Approve shop
            </Button>
          )}
          {waiting && (
            <Button
              variant="danger"
              disabled={setStatus.isPending}
              busy={setStatus.isPending}
              onClick={async () => {
                const answer = await adminConfirm({
                  title: `Reject ${shop.name}?`,
                  body: "The shop is not approved and stays hidden. You can restore it later from this page.",
                  confirmLabel: "Reject shop",
                  danger: true,
                  change: { before: "Waiting", after: "Rejected" },
                  reasons: REJECT_REASONS,
                  typeToConfirm: "REJECT",
                });
                if (!answer.ok || !answer.reason) return;
                setStatus.mutate(
                  { id: shop.id, body: { status: "disabled", reason: `Rejected: ${answer.reason}` } },
                  {
                    onSuccess: () => {
                      toast(`${shop.name} rejected`);
                      onDecided();
                    },
                  },
                );
              }}
            >
              Reject
            </Button>
          )}
          {waiting && <AskForMore party={{ shop: shop.id }} name={shop.name} asks={SHOP_ASKS} />}
          {!waiting && <ShopStatusActions shop={shop} />}
        </DecisionBar>
      </Can>
    </article>
  );
}

function RiderDetail({ rider, onDecided }: { rider: AdminRider; onDecided: () => void }) {
  const approve = useApproveRider();
  const reject = useSetRiderStatus();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const missing = missingFor(rider);
  const name = rider.name || rider.mobile;
  return (
    <article aria-labelledby={`rider-${rider.id}`} className="grid gap-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 id={`rider-${rider.id}`} className="text-[24px] font-bold">
            {rider.name || "No name yet"}
          </h2>
          {/* UI87-6: when the rider sent the finished sign-up. */}
          {rider.submitted_at && (
            <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ad-raised px-2.5 py-0.5 text-sm font-semibold text-ad-ink">
              Submitted, {new Date(rider.submitted_at).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric" })}
            </p>
          )}
          {/* UI78: an approved rider changed a document and is back in review. */}
          {rider.docs_changed_at && (
            <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ad-amber-soft px-2.5 py-0.5 text-sm font-semibold text-ad-amber-ink">
              Updated documents, {new Date(rider.docs_changed_at).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric" })}
            </p>
          )}
        </div>
        <MessageButton party={{ rider: rider.id }} name={name} />
      </header>
      <ul aria-label="Checklist" className="grid gap-1 rounded-xl bg-ad-raised p-3">
        {CHECKS.map(([key, label]) => (
          <li key={key} className={cn("flex items-center gap-2", !rider[key] && "font-semibold text-ad-amber-ink")}>
            {rider[key] ? <Check aria-hidden="true" className="size-4 text-ad-green" /> : <X aria-hidden="true" className="size-4" />}
            {label}
            {rider[key] ? " done" : " missing"}
          </li>
        ))}
      </ul>
      {/* UI84-9b: one viewer, so Previous/Next and Compare span both documents. */}
      <section aria-label="Documents" className="grid gap-3 sm:grid-cols-2">
        <DocumentViewer
          documents={(["selfie", "license"] as const)
            .filter((kind) => (kind === "selfie" ? rider.has_selfie : rider.has_license))
            .map((kind) => ({ src: riderPhotoUrl(rider.id, kind), label: `${kind === "selfie" ? "Selfie" : "License"} of ${name}` }))}
          thumbClassName="h-40 w-full"
          compare
        />
        {!rider.has_selfie && <NoFile label="No selfie yet." />}
        {!rider.has_license && <NoFile label="No license yet." />}
      </section>
      <Facts
        rows={[
          [
            "Mobile",
            <a key="tel" href={`tel:${rider.mobile}`} className="text-ad-blue underline-offset-2 hover:underline">
              {rider.mobile}
            </a>,
          ],
          ["Area", rider.area_name],
        ]}
      />
      {(approve.isError || reject.isError) && (
        <p role="alert" className="text-ad-red">
          {approve.isError ? errorMessage(approve.error, "The rider could not be approved.") : errorMessage(reject.error, "The rider could not be rejected.")}
        </p>
      )}
      <Can cap="approvals">
        <DecisionBar note={missing.length > 0 ? `Waiting for: ${missing.join(", ")}` : undefined}>
          <Button
            disabled={missing.length > 0 || approve.isPending}
            onClick={async () => {
              const answer = await confirm({
                title: `Approve ${name}?`,
                body: "They can go online and take deliveries.",
                confirmLabel: "Approve rider",
                change: { before: "Waiting", after: "Approved" },
              });
              if (!answer.ok) return;
              approve.mutate(rider.id, {
                onSuccess: () => {
                  toast(`${name} approved`);
                  onDecided();
                },
              });
            }}
          >
            Approve rider
          </Button>
          <Button
            variant="danger"
            disabled={reject.isPending}
            busy={reject.isPending}
            onClick={async () => {
              const answer = await confirm({
                title: `Reject ${name}?`,
                body: "They can't go online. You can restore them later.",
                confirmLabel: "Reject rider",
                danger: true,
                change: { before: "Waiting", after: "Rejected" },
                reasons: REJECT_REASONS,
                typeToConfirm: "REJECT",
              });
              if (!answer.ok || !answer.reason) return;
              reject.mutate(
                { id: rider.id, status: "disabled", reason: `Rejected: ${answer.reason}` },
                {
                  onSuccess: () => {
                    toast(`${name} rejected`);
                    onDecided();
                  },
                },
              );
            }}
          >
            Reject
          </Button>
          <AskForMore party={{ rider: rider.id }} name={name} asks={RIDER_ASKS} />
        </DecisionBar>
      </Can>
    </article>
  );
}

function Queue({
  label,
  items,
  open,
  onOpen,
  late,
  pick,
}: {
  label: string;
  items: Item[];
  open: string | null;
  onOpen: (key: string) => void;
  late: (iso: string) => boolean;
  pick?: { has: (id: number) => boolean; toggle: (id: number) => void };
}) {
  return (
    <ul aria-label={label} className="grid content-start gap-1">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-1">
          {/* UI31-5: only ready items can be picked for a bulk approve. */}
          {pick && (
            <span className="grid min-h-11 w-8 shrink-0 place-items-center">
              {!item.missing && (
                <input
                  type="checkbox"
                  aria-label={`Pick ${item.title}`}
                  checked={pick.has(idOf(item.key))}
                  onChange={() => pick.toggle(idOf(item.key))}
                  className="size-4 accent-ad-green"
                />
              )}
            </span>
          )}
          <button
            type="button"
            aria-current={open === item.key ? "true" : undefined}
            onClick={() => onOpen(item.key)}
            className={cn(
              "grid w-full min-w-0 gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-ad-raised",
              open === item.key && "bg-ad-green-soft hover:bg-ad-green-soft",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span data-title className="font-semibold">
                {item.title}
              </span>
              <span
                data-age
                data-late={late(item.since) || undefined}
                className={cn(
                  "ad-num shrink-0 rounded-full px-2 text-xs font-semibold",
                  late(item.since) ? "bg-ad-amber-soft text-ad-amber-ink" : "bg-ad-raised text-ad-muted",
                )}
              >
                {waited(item.since).text}
              </span>
            </span>
            <span className="text-sm text-ad-muted">
              {item.detail} · {item.missing ? `missing ${item.missing}` : "ready"}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ApprovalsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  const shops = useAdminShops();
  const riders = useAdminRiders();
  const qrs = usePendingPaymentQrs();
  const raw = params.get("tab");
  const tab: Tab = raw === "riders" || raw === "qrs" ? raw : "shops";
  // UI15-6: All shops moved to the Shops page; old links land there.
  useEffect(() => {
    if (raw !== "all") return;
    const id = params.get("open")?.match(/^shop-(\d+)$/)?.[1];
    router.replace(id ? `/admin/shops/${id}` : "/admin/shops");
  }, [raw, params, router]);

  const waitingShops = (shops.data ?? []).filter((s) => s.status === "pending");
  const waitingRiders = (riders.data ?? []).filter((r) => r.status === "pending");

  const items: Item[] =
    tab === "riders"
      ? waitingRiders.map((r) => ({
          key: `rider-${r.id}`,
          title: r.name || r.mobile,
          detail: r.area_name,
          since: r.created_at,
          missing: missingFor(r).length,
        }))
      : waitingShops.map((s) => ({
          key: `shop-${s.id}`,
          title: s.name,
          detail: `${s.category}, ${s.area_name}`,
          since: s.created_at,
          missing: s.has_id_photo ? 0 : 1,
        }));
  // UI16-4: the approval target (days) from Settings; past it is amber.
  const settings = useSettings();
  const target = Number(settings.data?.find((x) => x.key === "approval_target_days")?.value ?? 1) || 1;
  const late = (iso: string) => waited(iso).days > target;
  const oldest = [...waitingShops.map((x) => x.created_at), ...waitingRiders.map((x) => x.created_at)].sort()[0];
  const keys = items.map((item) => item.key);
  const current = open && keys.includes(open) ? open : (keys[0] ?? null);
  // UI31-5: approve several ready shops or riders at once (UI32-1: Full only).
  const canChange = useCan("approvals");
  const pick = usePicked();
  const approveShop = useApproveShop();
  const approveRider = useApproveRider();
  const bulkConfirm = useAdminConfirm();
  const [bulk, setBulk] = useState<BulkResult<number> | null>(null);
  const [bulkTab, setBulkTab] = useState(tab);
  if (bulkTab !== tab) {
    setBulkTab(tab);
    pick.clear();
    setBulk(null);
  }
  const nameOf = (id: number) => items.find((item) => idOf(item.key) === id)?.title ?? `#${id}`;
  const what = tab === "riders" ? "riders" : "shops";
  const approvePicked = async () => {
    const ids = pick.picked;
    const names = ids.slice(0, 5).map(nameOf).join(", ") + (ids.length > 5 ? `, and ${ids.length - 5} more` : "");
    const answer = await bulkConfirm({ title: `Approve ${ids.length} ${what}?`, body: names, confirmLabel: `Approve ${ids.length}` });
    if (!answer.ok) return;
    const result = await runBulk(ids, (id) => (tab === "riders" ? approveRider.mutateAsync(id) : approveShop.mutateAsync(id)));
    setBulk(result);
    pick.setPicked(result.failed.map((f) => f.item));
  };

  useEffect(() => {
    if (tab === "qrs") return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey || (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.key !== "j" && event.key !== "k") return;
      const next = step(keys, current, event.key === "j" ? 1 : -1);
      if (next) setOpen(next);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tab, keys, current, setOpen]);

  const setTab = (next: Tab) => {
    const query = new URLSearchParams();
    query.set("tab", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  /** After a decision the item leaves the queue: open the one after it. */
  const next = () => {
    const after = keys[keys.indexOf(current ?? "") + 1] ?? keys.find((key) => key !== current) ?? null;
    setOpen(after && after !== current ? after : null);
  };

  const shop = current?.startsWith("shop-") ? shops.data?.find((s) => `shop-${s.id}` === current) : undefined;
  const rider = current?.startsWith("rider-") ? riders.data?.find((r) => `rider-${r.id}` === current) : undefined;
  const loading = tab === "riders" ? riders.isPending : shops.isPending;
  const failed = tab === "riders" ? riders.isError : shops.isError;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={<>Approvals</>}
        description={<>New shops and riders, payment QRs, and any shop&apos;s status. Press j or k for the next one.</>}
        actions={
          <RecentDecisions
            title="Approved recently"
            what={["shop.approved", "rider.approved"]}
            verb={{ "shop.approved": "approved", "rider.approved": "approved" }}
            empty="Nothing approved yet."
          />
        }
      />
      <StatTiles
        label="Waiting at a glance"
        loading={shops.isPending || riders.isPending}
        tiles={[
          { key: "shops", label: "Shops waiting", value: waitingShops.length },
          { key: "riders", label: "Riders waiting", value: waitingRiders.length },
          { key: "qrs", label: "QRs to check", value: qrs.data?.length ?? 0 },
          {
            key: "oldest",
            label: "Oldest waiting",
            value: oldest ? waited(oldest).text : "—",
            sub: `target ${target} ${target === 1 ? "day" : "days"}`,
            tone: oldest && late(oldest) ? "amber" : "plain",
          },
        ]}
      />
      {/* UI19-5: the Queue choice and the waiting list on the left; the decision on the right. */}
      <FilterRail
        filters={
          <>
            <ShowFilter
              label="Queue"
              value={tab}
              onChange={(value) => setTab(value as Tab)}
              options={[
                { value: "shops", label: "Shops", icon: Store, count: waitingShops.length },
                { value: "riders", label: "Riders", icon: Bike, count: waitingRiders.length },
                { value: "qrs", label: "Payment QRs", icon: QrCode, count: qrs.data?.length },
              ]}
            />
          </>
        }
      >
        {tab === "qrs" ? (
          <PaymentQrApprovals />
        ) : loading ? (
          <Skeleton label="Loading approvals" lines={6} />
        ) : failed ? (
          <ErrorState
            message={tab === "riders" ? "Riders could not be loaded." : "Shops could not be loaded."}
            onRetry={() => void (tab === "riders" ? riders.refetch() : shops.refetch())}
          />
        ) : items.length === 0 ? (
          <EmptyState title="Nothing is waiting." />
        ) : (
          // UI43-2: the waiting list beside the decision (stacked on phones).
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
            <div className="rounded-xl border border-ad-line bg-ad-surface p-3 lg:sticky lg:top-20">
              <Queue
                label={tab === "riders" ? "Riders waiting" : "Shops waiting"}
                items={items}
                open={current}
                onOpen={setOpen}
                late={late}
                pick={canChange ? pick : undefined}
              />
            </div>
            <div className="min-w-0 rounded-xl border border-ad-line bg-ad-surface p-5 pb-5">
              {shop && <ShopDetail key={shop.id} shop={shop} onDecided={next} />}
              {rider && <RiderDetail key={rider.id} rider={rider} onDecided={next} />}
            </div>
          </div>
        )}
      </FilterRail>
      {tab !== "qrs" && canChange && (
        <BulkBar
          count={pick.picked.length}
          onClear={() => {
            pick.clear();
            setBulk(null);
          }}
          summary={bulk && <BulkSummary result={bulk} verb="approved" name={nameOf} />}
        >
          <Button size="sm" onClick={() => void approvePicked()}>
            Approve {pick.picked.length}
          </Button>
        </BulkBar>
      )}
    </div>
  );
}
