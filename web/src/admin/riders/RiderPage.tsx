"use client";

/**
 * UI15-7: one rider's page. Overview (deliveries and earnings by period
 * against the period before, offers accepted, cash on hand; from Settings →
 * Rider page), Deliveries, Documents and Location.
 */
import { MapPin, MessageSquare, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  riderPhotoUrl,
  useAdminRider,
  useAudit,
  useRiderDeliveries,
  useRiderOverview,
  useRiderPagePref,
  useRiderSettle,
  useSetRiderStatus,
} from "@/api/admin";
import { formatPeso } from "@/lib/money";
import { errorMessage } from "@/api/client";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { cn } from "@/lib/cn";

import { MessageButton } from "../messages/MessageButton";
import { HOLD_LENGTHS, HOLD_REASONS } from "../orders/OrdersDesk";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { RESTORED_REASON } from "../ui/restore";
import { useAdminConfirm } from "../ui/confirm";
import { useToast } from "../ui/toast";
import { adButton } from "../ui/button";
import { Money } from "../ui/money";
import { ProfileBand, StickyTabs } from "../ui/profile-band";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { Can } from "../shell/useRole";
import { RIDER_REASONS } from "./RiderBulk";
import { RIDER_STATUS } from "./RidersDesk";

type Tab = "overview" | "deliveries" | "documents" | "location";
const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "deliveries", label: "Deliveries" },
  { value: "documents", label: "Documents" },
  { value: "location", label: "Location" },
];
const peso = (v: string | number) => `₱${Number(v).toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
const day = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
const when = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const BAR = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-[50%]", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];

type RiderDetail = NonNullable<ReturnType<typeof useAdminRider>["data"]>;

/** UI37-3: cash on hand against the rider_cash_alert setting, and a text asking them to settle. */
function CashCard({ rider }: { rider: RiderDetail }) {
  const settle = useRiderSettle();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const cash = Number(rider.cash_on_hand ?? 0);
  const alert = Number(rider.cash_alert ?? 0);
  const over = alert > 0 && cash >= alert;
  const name = rider.name || rider.mobile;
  const amount = formatPeso(rider.cash_on_hand ?? "0");
  return (
    <section aria-labelledby="rider-cash" className="grid gap-3 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="rider-cash" className="text-sm font-semibold text-ad-muted">
            Cash on hand
          </h2>
          <Money value={rider.cash_on_hand ?? "0"} className="text-2xl font-bold" />
        </div>
        <Can cap={["money", "operations"]}>
          <Button
            variant="secondary"
            size="sm"
            disabled={!rider.mobile || cash <= 0 || settle.isPending}
            title={!rider.mobile ? "This rider has no mobile number." : cash <= 0 ? "Nothing to settle." : undefined}
            onClick={async () => {
              const answer = await confirm({
                title: `Text ${name} to settle ${amount}?`,
                body: `They'll get: "Openow: please settle ${amount} at the office today." You can ask once every 4 hours.`,
                confirmLabel: "Send text",
              });
              if (!answer.ok) return;
              settle.mutate(rider.id, {
                onSuccess: (sent) => toast(`Text sent to ${formatPhone(sent.sent_to)}.`),
                onError: (error) => toast(errorMessage(error, "The text could not be sent.")),
              });
            }}
          >
            Text to settle cash
          </Button>
        </Can>
      </div>
      {alert > 0 && (
        <>
          <meter
            min={0}
            max={alert}
            high={alert * 0.8}
            value={Math.min(cash, alert)}
            aria-label={`Cash on hand against the ${formatPeso(alert)} alert`}
            className="h-2 w-full"
          />
          <p className={cn("text-sm", over ? "font-semibold text-ad-amber-ink" : "text-ad-muted")}>
            {over ? `At or over the ${formatPeso(alert)} alert. Ask them to settle.` : `${formatPeso(alert - cash)} below the ${formatPeso(alert)} alert.`}
          </p>
        </>
      )}
    </section>
  );
}

const HISTORY_CODES = new Set(["rider.approved", "rider.status_changed"]);

/** UI37-3: the last 10 status changes, from the audit log, with who and why. */
function StatusHistory({ rider }: { rider: RiderDetail }) {
  const audit = useAudit(String(rider.id), false, { targetType: "riders.rider", what: [...HISTORY_CODES], limit: 10 });
  const rows = (audit.data ?? []).filter((e) => HISTORY_CODES.has(e.what)).slice(0, 10);
  return (
    <section aria-labelledby="rider-history" className="grid gap-2">
      <h2 id="rider-history" className="text-[19px] font-bold">
        Status history
      </h2>
      {audit.isPending ? (
        <Skeleton label="Loading the status history" lines={3} />
      ) : audit.isError ? (
        <ErrorState message="The status history could not be loaded." onRetry={() => void audit.refetch()} />
      ) : rows.length === 0 ? (
        <p className="text-ad-muted">No status changes yet.</p>
      ) : (
        <ul aria-label="Status history" className="grid divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
          {rows.map((e) => {
            const after = (e.after ?? {}) as { status?: string; reason?: string; until?: string | null };
            const status = RIDER_STATUS[after.status ?? (e.what === "rider.approved" ? "approved" : "")]?.[0] ?? "Changed";
            return (
              <li key={e.id} className="grid gap-0.5 px-4 py-2.5">
                <span className="font-semibold">
                  {status}
                  {after.until ? ` until ${when(after.until)}` : ""}
                </span>
                <span className="text-sm text-ad-muted">
                  {e.who_label || "System"} · <span className="ad-num">{when(e.when)}</span>
                  {after.reason ? ` · ${after.reason}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link href={`/admin/audit?q=${encodeURIComponent(rider.name || rider.mobile)}`} className="justify-self-start text-sm font-semibold text-ad-green hover:underline">
        See all in Audit log
      </Link>
    </section>
  );
}

function Overview({ id }: { id: number }) {
  const pref = useRiderPagePref();
  const figures = pref.data?.figures ?? ["deliveries", "earnings", "avg_fee", "offer_acceptance"];
  const overview = useRiderOverview(id, pref.data?.periods ?? ["yesterday", "week", "month"]);
  if (overview.isPending) return <Skeleton label="Loading the overview" lines={5} />;
  if (overview.isError) return <ErrorState message="The overview could not be loaded." onRetry={() => void overview.refetch()} />;
  const data = overview.data;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 md:grid-cols-3">
        {data.periods.map((p) => {
          const now = Number(p.earnings);
          const before = Number(p.previous_earnings);
          const width = Math.round((now / Math.max(1, now, before)) * 10);
          const change = p.change === null ? null : Number(p.change);
          return (
            <section key={p.key} role="group" aria-label={p.label} className="grid gap-2 rounded-xl border border-ad-line bg-ad-surface p-4">
              <h2 className="text-sm font-semibold text-ad-muted">{p.label}</h2>
              {figures.includes("earnings") && <p className="ad-num text-[26px] leading-none font-bold">{peso(p.earnings)}</p>}
              {figures.includes("earnings") && (
                <div role="progressbar" aria-label={`${p.label} earnings against the period before`} aria-valuemin={0} aria-valuemax={10} aria-valuenow={width} className="h-2.5 overflow-hidden rounded-full bg-ad-raised">
                  <div className={cn("h-full rounded-full", change !== null && change < 0 ? "bg-ad-amber" : "bg-ad-green", BAR[width])} />
                </div>
              )}
              <p className={cn("text-sm", change === null ? "text-ad-muted" : change >= 0 ? "text-ad-green" : "text-ad-amber-ink")}>
                {change === null ? "Nothing to compare yet" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("en-PH")}% vs the period before`}
              </p>
              <p className="flex flex-wrap gap-x-3 text-sm text-ad-muted">
                {figures.includes("deliveries") && <span className="ad-num">{p.deliveries} deliveries</span>}
                {figures.includes("avg_fee") && <span className="ad-num">avg {peso(p.avg_fee)}</span>}
              </p>
            </section>
          );
        })}
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-[15px] sm:grid-cols-[auto_1fr]">
        {figures.includes("offer_acceptance") && (
          <>
            <dt className="text-ad-muted">Offers accepted, last 30 days</dt>
            <dd className="ad-num font-semibold">{data.offer_acceptance === null ? "—" : `${data.offer_acceptance}%`}</dd>
          </>
        )}
      </dl>
    </div>
  );
}

function Deliveries({ id }: { id: number }) {
  const deliveries = useRiderDeliveries(id);
  if (deliveries.isPending) return <Skeleton label="Loading deliveries" lines={5} />;
  if (deliveries.isError) return <ErrorState message="Deliveries could not be loaded." onRetry={() => void deliveries.refetch()} />;
  type Row = (typeof deliveries.data)[number];
  const columns: Column<Row>[] = [
    { key: "id", header: "Order", cell: (d) => <Link href={`/admin/orders?id=${d.id}`} className="font-semibold text-ad-green hover:underline">#{d.id}</Link> },
    { key: "when", header: "Placed", cell: (d) => <span className="ad-num">{when(d.created_at)}</span>, sortBy: (d) => d.created_at },
    { key: "shop", header: "Shop", cell: (d) => d.shop_name },
    { key: "where", header: "To", cell: (d) => d.barangay },
    { key: "fee", header: "Fee", align: "right", cell: (d) => <span className="ad-num">₱{Number(d.delivery_fee).toFixed(2)}</span> },
  ];
  return <Table caption="A rider's deliveries" prefKey="deliveries" rows={deliveries.data} columns={columns} rowKey={(d) => d.id} rowLabel={(d) => `Order #${d.id}`} empty="No deliveries yet." />;
}


/** UI16-6: pause (with how long), restore or disable a rider, with a reason. */
export function RiderStatusActions({ rider }: { rider: { id: number; name?: string; status?: string } }) {
  const setStatus = useSetRiderStatus();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const name = rider.name || "this rider";
  const change = async (status: "paused" | "approved" | "disabled") => {
    let hold = "2h";
    // UI58: back from a pause is "Unpause"; back from disabled is "Restore".
    const back = rider.status === "paused" ? "Unpause" : "Restore";
    const words = { paused: "Pause", approved: back, disabled: "Disable" }[status];
    if (status === "approved") {
      const ok = await confirm({
        title: `${back} ${name}?`,
        body: "They can go online and take deliveries again.",
        confirmLabel: `${back} rider`,
      });
      if (!ok.ok) return;
      setStatus.mutate(
        { id: rider.id, status, reason: RESTORED_REASON },
        {
          onSuccess: () => toast(`${name}: ${back === "Unpause" ? "unpaused" : "restored"}`),
          onError: (error) => toast(errorMessage(error, "The rider could not be changed.")),
        },
      );
      return;
    }
    const answer = await confirm({
      title: `${words} ${name}?`,
      body:
        status === "paused" ? (
          <label className="grid gap-1 text-sm font-semibold">
            How long
            <select
              defaultValue="2h"
              onChange={(e) => {
                hold = e.target.value;
              }}
              className="ad-select min-h-10 w-56 appearance-none rounded-lg border border-ad-line bg-ad-surface pr-10 pl-3 font-normal"
            >
              {HOLD_LENGTHS.map((h) => (
                <option key={h.value} value={h.value}>
                  {h.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          "They can't go online or take deliveries until restored."
        ),
      confirmLabel: `${words} rider`,
      danger: true,
      reasons: status === "paused" ? HOLD_REASONS : RIDER_REASONS,
    });
    if (!answer.ok || !answer.reason) return;
    setStatus.mutate(
      { id: rider.id, status, reason: answer.reason, ...(status === "paused" ? { hold: hold as "2h" } : {}) },
      {
        onSuccess: () => toast(`${name}: ${words.toLowerCase()}d`),
        onError: (error) => toast(errorMessage(error, "The rider could not be changed.")),
      },
    );
  };
  return (
    <>
      {rider.status === "approved" && (
        <Button variant="secondary" size="sm" onClick={() => void change("paused")}>
          Pause
        </Button>
      )}
      {(rider.status === "paused" || rider.status === "disabled") && (
        <Button variant="secondary" size="sm" onClick={() => void change("approved")}>
          {rider.status === "paused" ? "Unpause" : "Restore"}
        </Button>
      )}
      {rider.status !== "disabled" && rider.status !== "pending" && (
        <Button variant="secondary" size="sm" onClick={() => void change("disabled")}>
          Disable
        </Button>
      )}
    </>
  );
}

export function RiderPage({ id }: { id: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const rider = useAdminRider(id);
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.value === raw) ? (raw as Tab) : "overview";
  if (rider.isPending) return <Skeleton label="Loading the rider" lines={6} />;
  if (rider.isError) return <ErrorState message="This rider could not be loaded." onRetry={() => void rider.refetch()} />;
  const r = rider.data;
  const [statusText, tone] = RIDER_STATUS[r.status ?? ""] ?? [r.status ?? "", "neutral"];
  const map = r.lat !== null && r.lng !== null ? `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}` : null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <ProfileBand
        back={{ href: "/admin/riders", label: "All riders" }}
        name={r.name || formatPhone(r.mobile)}
        chips={
          <>
            <Badge tone={tone}>{statusText}</Badge>
            <Badge tone={r.online ? "green" : "neutral"}>{r.online ? "Online" : "Offline"}</Badge>
          </>
        }
        facts={[
          { label: "Area", value: r.area_name },
          ...(r.place_label ? [{ label: "Lives in", value: r.place_label }] : []),
          { label: "Mobile", value: formatPhone(r.mobile) },
          ...(r.created_at ? [{ label: "Joined", value: day(r.created_at) }] : []),
        ]}
        actions={
          <>
            <Can cap={["operations", "approvals"]}>
              <RiderStatusActions rider={r} />
            </Can>
            <MessageButton party={{ rider: r.id }} name={r.name || r.mobile} />
            <a className={adButton({ variant: "secondary", size: "sm" })} href={`tel:${r.mobile}`}>
              <Phone aria-hidden="true" className="size-4" /> Call
            </a>
            <a className={adButton({ variant: "secondary", size: "sm" })} href={`sms:${r.mobile}`}>
              <MessageSquare aria-hidden="true" className="size-4" /> Text
            </a>
          </>
        }
      />
      <StickyTabs>
      <Tabs label="Rider" tabs={TABS} value={tab} onChange={(next) => router.replace(next === "overview" ? pathname : `${pathname}?tab=${next}`, { scroll: false })} />
      </StickyTabs>
      {tab === "overview" && (
        <>
          <CashCard rider={r} />
          <Overview id={id} />
          <StatusHistory rider={r} />
        </>
      )}
      {tab === "deliveries" && <Deliveries id={id} />}
      {tab === "documents" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {r.has_license ? (
            <DocumentViewer documents={[{ src: riderPhotoUrl(id, "license"), label: `Driver's license of ${r.name}` }]} thumbClassName="h-48 w-full" />
          ) : (
            <p className="text-ad-muted">No license photo yet.</p>
          )}
          {r.has_selfie ? (
            <DocumentViewer documents={[{ src: riderPhotoUrl(id, "selfie"), label: `Selfie of ${r.name}` }]} thumbClassName="h-48 w-full" />
          ) : (
            <p className="text-ad-muted">No selfie yet.</p>
          )}
        </div>
      )}
      {tab === "location" &&
        (map && r.location_at ? (
          <p className="flex flex-wrap items-center gap-3">
            Last shared {when(r.location_at)}.
            <a className={adButton({ variant: "secondary", size: "sm" })} href={map} target="_blank" rel="noreferrer">
              <MapPin aria-hidden="true" className="size-4" /> Open in maps
            </a>
          </p>
        ) : (
          <p className="text-ad-muted">No location shared. Riders share it only while online.</p>
        ))}
    </div>
  );
}
