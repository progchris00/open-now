"use client";

/**
 * UI15-6: one shop's page. Overview (sales by period against the period
 * before, acceptance, a 30-day trend; figures and periods from Settings →
 * Shop page), Menu, Documents, Hours & check-ins, Orders and People.
 */
import { MessageSquare, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { CheckInCalendar } from "./CheckInCalendar";
import { useAdminShop, useShopCheckIns, useShopOverview, useShopPagePref, useShopProducts } from "@/api/admin";
import { ShopDocuments } from "@/features/admin/ShopDocuments";
import { StaffPanel } from "@/features/admin/StaffPanel";
import { cn } from "@/lib/cn";

import { ShopStatusActions } from "../approvals/ApprovalsDesk";
import { MessageButton } from "../messages/MessageButton";
import { Badge } from "../ui/badge";
import { adButton } from "../ui/button";
import { formatPhone } from "../ui/phone";
import { ProfileBand, StickyTabs } from "../ui/profile-band";
import { ErrorState, Skeleton } from "../ui/states";
import { Tabs } from "../ui/tabs";
import { Can } from "../shell/useRole";
import { SHOP_STATUS } from "./ShopsDesk";

type Tab = "overview" | "menu" | "documents" | "hours" | "orders" | "people";
const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "menu", label: "Menu" },
  { value: "documents", label: "Documents" },
  { value: "hours", label: "Hours & check-ins" },
  { value: "orders", label: "Orders" },
  { value: "people", label: "People" },
];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const day = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
const peso = (v: string | number) => `₱${Number(v).toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;

const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

function hhmm(t: string | null | undefined) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function Overview({ id }: { id: number }) {
  const pref = useShopPagePref();
  const figures = pref.data?.figures ?? ["sales", "orders", "avg_order_value", "acceptance_rate"];
  const overview = useShopOverview(id, pref.data?.periods ?? ["yesterday", "week", "month"]);
  if (overview.isPending) return <Skeleton label="Loading the overview" lines={5} />;
  if (overview.isError) return <ErrorState message="The overview could not be loaded." onRetry={() => void overview.refetch()} />;
  const data = overview.data;
  const top = Math.max(1, ...data.daily.map((d) => Number(d.sales)));
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 md:grid-cols-3">
        {data.periods.map((p) => {
          const sales = Number(p.sales);
          const before = Number(p.previous_sales);
          const width = Math.round((Math.min(sales, Math.max(sales, before)) / Math.max(1, sales, before)) * 100);
          const change = p.change === null ? null : Number(p.change);
          return (
            <section key={p.key} role="group" aria-label={p.label} className="grid gap-2 rounded-xl border border-ad-line bg-ad-surface p-4">
              <h2 className="text-sm font-semibold text-ad-muted">{p.label}</h2>
              {figures.includes("sales") && <p className="ad-num text-[26px] leading-none font-bold">{peso(p.sales)}</p>}
              {figures.includes("sales") && (
                <div
                  role="progressbar"
                  aria-label={`${p.label} sales against the period before`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={width}
                  className="h-2.5 overflow-hidden rounded-full bg-ad-raised"
                >
                  <div className={cn("h-full rounded-full", change !== null && change < 0 ? "bg-ad-amber" : "bg-ad-green", BAR[Math.round(width / 10)])} />
                </div>
              )}
              <p className={cn("text-sm", change === null ? "text-ad-muted" : change >= 0 ? "text-ad-green" : "text-ad-amber-ink")}>
                {change === null ? "Nothing to compare yet" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("en-PH")}% vs the period before`}
                <span className="text-ad-muted"> ({peso(p.previous_sales)})</span>
              </p>
              <p className="flex flex-wrap gap-x-3 text-sm text-ad-muted">
                {figures.includes("orders") && <span className="ad-num">{p.orders} orders</span>}
                {figures.includes("avg_order_value") && <span className="ad-num">avg {peso(p.avg_order_value)}</span>}
              </p>
            </section>
          );
        })}
      </div>
      {figures.includes("acceptance_rate") && (
        <p className="text-[15px]">
          Accepted <strong className="ad-num">{data.acceptance_rate === null ? "—" : `${data.acceptance_rate}%`}</strong> of the orders it answered in the last 30 days.
        </p>
      )}
      <section aria-labelledby="trend" className="grid gap-2">
        <h2 id="trend" className="font-bold">
          Sales, last 30 days
        </h2>
        <div className="flex h-24 items-end gap-1" role="img" aria-label={`Daily sales for the last 30 days; best day ${peso(top)}.`}>
          {data.daily.map((d) => (
            <span
              key={d.date}
              title={`${d.date}: ${peso(d.sales)}, ${d.orders} orders`}
              className={cn("min-w-1 flex-1 rounded-t bg-ad-green/70", HEIGHT[Math.round((Number(d.sales) / top) * 10)])}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

/* Tailwind needs whole class names (no inline styles in the admin). */
const BAR = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-[50%]", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];
const HEIGHT = ["h-0.5", "h-[10%]", "h-[20%]", "h-[30%]", "h-[40%]", "h-[50%]", "h-[60%]", "h-[70%]", "h-[80%]", "h-[90%]", "h-full"];

function Menu({ id }: { id: number }) {
  const products = useShopProducts(id);
  if (products.isPending) return <Skeleton label="Loading the menu" lines={5} />;
  if (products.isError) return <ErrorState message="The menu could not be loaded." onRetry={() => void products.refetch()} />;
  if (products.data.length === 0) return <p className="text-ad-muted">No products yet.</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {products.data.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-ad-line bg-ad-surface p-3">
          <span className="grid">
            <span className="font-semibold">{p.name}</span>
            {p.section && <span className="text-xs text-ad-muted">{p.section}</span>}
          </span>
          <span className="grid justify-items-end gap-1">
            <span className="ad-num">₱{Number(p.price).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
            {!p.available && <Badge tone="neutral">Sold out today</Badge>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Hours({ id, hours }: { id: number; hours: { day: number; opens: string | null; closes: string | null; closed: boolean }[] }) {
  const days = useShopCheckIns(id);
  const todayIndex = (new Date(`${manilaToday()}T00:00:00Z`).getUTCDay() + 6) % 7;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <section aria-labelledby="week-hours" className="grid content-start gap-2">
        <h2 id="week-hours" className="font-bold">
          Usual hours
        </h2>
        <dl className="grid content-start grid-cols-[8rem_minmax(0,1fr)] gap-y-1.5 text-[15px]">
          {hours.map((h) => (
            <div key={h.day} className="contents">
              <dt className={h.day === todayIndex ? "font-semibold text-ad-ink" : "text-ad-muted"}>
                {DAYS[h.day]}
                {h.day === todayIndex && <span className="sr-only"> (today)</span>}
              </dt>
              <dd className="ad-num">{h.closed || !h.opens ? "Closed" : `${hhmm(h.opens)} – ${hhmm(h.closes)}`}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="checkins" className="grid content-start gap-2">
        <h2 id="checkins" className="font-bold">
          Check-ins, last 30 days
        </h2>
        {/* UI25-4: a calendar with real dates, not squares. */}
        {days.isError ? (
          <p className="text-ad-muted">Check-ins could not be loaded.</p>
        ) : days.data ? (
          <CheckInCalendar days={days.data} hours={hours} today={manilaToday()} />
        ) : (
          <p className="text-ad-muted">Loading check-ins…</p>
        )}
      </section>
    </div>
  );
}

export function ShopPage({ id }: { id: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const shop = useAdminShop(id);
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.value === raw) ? (raw as Tab) : "overview";
  if (shop.isPending) return <Skeleton label="Loading the shop" lines={6} />;
  if (shop.isError) return <ErrorState message="This shop could not be loaded." onRetry={() => void shop.refetch()} />;
  const s = shop.data;
  const [statusText, tone] = SHOP_STATUS[s.status ?? ""] ?? [s.status ?? "", "neutral"];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <ProfileBand
        back={{ href: "/admin/shops", label: "All shops" }}
        name={s.name}
        chips={<Badge tone={tone}>{statusText}</Badge>}
        facts={[
          { label: "Type", value: s.category_name },
          { label: "Place", value: s.place_label || `${s.barangay}, ${s.area_name}` },
          { label: "Owner's mobile", value: formatPhone(s.owner_mobile) },
          ...(s.created_at ? [{ label: "Joined", value: day(s.created_at) }] : []),
        ]}
        actions={
          <>
            <Can cap={["operations", "approvals"]}>
              <ShopStatusActions shop={s} />
            </Can>
            <MessageButton party={{ shop: s.id }} name={s.name} />
            <a className={adButton({ variant: "secondary", size: "sm" })} href={`tel:${s.owner_mobile}`}>
              <Phone aria-hidden="true" className="size-4" /> Call
            </a>
            <a className={adButton({ variant: "secondary", size: "sm" })} href={`sms:${s.owner_mobile}`}>
              <MessageSquare aria-hidden="true" className="size-4" /> Text
            </a>
          </>
        }
      />
      <StickyTabs>
      <Tabs label="Shop" tabs={TABS} value={tab} onChange={(next) => router.replace(next === "overview" ? pathname : `${pathname}?tab=${next}`, { scroll: false })} />
      </StickyTabs>
      {tab === "overview" && <Overview id={id} />}
      {tab === "menu" && <Menu id={id} />}
      {tab === "documents" && <ShopDocuments shop={s as never} />}
      {tab === "hours" && <Hours id={id} hours={s.hours as never} />}
      {tab === "orders" && (
        <p>
          <Link href={`/admin/orders?shop=${id}`} className="font-semibold text-ad-green hover:underline">
            See {s.name}&apos;s orders on the Orders page →
          </Link>
        </p>
      )}
      {tab === "people" && <StaffPanel shopId={s.id} shopName={s.name} />}
    </div>
  );
}
