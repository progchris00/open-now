"use client";

/**
 * UI4-6 Today's shops: each shop's check-in answer for today in one area,
 * filtered by answer (shops that haven't answered first, in amber), and
 * pausing or resuming the whole area with the reason customers see.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { usePauseArea, useShopsToday } from "@/api/admin";
import { type Area, useAreas } from "@/api/catalog";
import { errorMessage } from "@/api/client";

import { Badge, type Tone } from "../ui/badge";
import { adButton, Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Select } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";

type Row = {
  id: number; name: string; status: string; answer: string | null; reason: string; message: string; is_open: boolean;
  lat?: number; lng?: number; phone?: string;
};

/** UI5-1: a maps link for the shop's pin (opens the phone's map app). */
export const mapLink = (r: Pick<Row, "lat" | "lng">) =>
  r.lat === undefined || r.lng === undefined ? null : `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`;
export type Filter = "silent" | "open" | "closed" | "all";

const ANSWERS: Record<string, [string, Tone]> = {
  usual: ["Usual hours", "green"],
  different: ["Different hours", "blue"],
  closed: ["Closed today", "neutral"],
};

export const PAUSE_REASONS = ["Typhoon or heavy rain", "Power outage", "Holiday", "Not enough riders", "Other"];

export function filterRows(rows: Row[], filter: Filter): Row[] {
  if (filter === "silent") return rows.filter((r) => !r.answer);
  if (filter === "open") return rows.filter((r) => r.is_open);
  if (filter === "closed") return rows.filter((r) => r.answer === "closed" || !r.is_open);
  return rows;
}

function PauseArea({ area }: { area: Area }) {
  const pause = usePauseArea();
  const confirm = useAdminConfirm();
  const toast = useToast();
  return (
    <div className="grid justify-items-end gap-1">
      {area.paused ? (
        <Button
          variant="secondary"
          disabled={pause.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: `Resume ${area.name}?`,
              body: "Customers can order from its shops again.",
              confirmLabel: "Resume ordering",
              change: { before: "Paused", after: "Taking orders" },
            });
            if (!answer.ok) return;
            pause.mutate({ id: area.id, paused: false, reason: "" }, { onSuccess: () => toast(`${area.name}: ordering resumed`) });
          }}
        >
          Resume {area.name}
        </Button>
      ) : (
        <Button
          variant="danger"
          disabled={pause.isPending}
          onClick={async () => {
            const answer = await confirm({
              title: `Pause ordering in ${area.name}?`,
              body: "Customers see the reason and can't order until you resume.",
              confirmLabel: "Pause ordering",
              danger: true,
              change: { before: "Taking orders", after: "Paused" },
              reasons: PAUSE_REASONS,
            });
            if (!answer.ok || !answer.reason) return;
            pause.mutate({ id: area.id, paused: true, reason: answer.reason }, { onSuccess: () => toast(`${area.name}: ordering paused`) });
          }}
        >
          Pause {area.name}
        </Button>
      )}
      {pause.isError && (
        <p role="alert" className="text-sm text-ad-red">
          {errorMessage(pause.error, "The area could not be changed.")}
        </p>
      )}
    </div>
  );
}

export function ShopsTodayDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const areas = useAreas();
  const picked = Number(params.get("area")) || null;
  const areaId = (picked && areas.data?.some((a) => a.id === picked) ? picked : null) ?? areas.data?.[0]?.id ?? null;
  const area = areas.data?.find((a) => a.id === areaId);
  const shops = useShopsToday(areaId);
  const raw = params.get("show");
  const filter: Filter = raw === "open" || raw === "closed" || raw === "all" ? raw : "silent";

  const go = (changes: Record<string, string>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) query.set(key, value);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  const rows = shops.data ?? [];
  const silent = filterRows(rows, "silent").length;
  const columns: Column<Row>[] = [
    { key: "name", header: "Shop", cell: (r) => <span className="font-semibold">{r.name}</span>, sortBy: (r) => r.name },
    {
      key: "answer",
      header: "Check-in",
      cell: (r) => {
        const answer = r.answer ? ANSWERS[r.answer] : null;
        return (
          <span className="grid gap-1">
            {answer ? <Badge tone={answer[1]}>{answer[0]}</Badge> : <Badge tone="amber">No answer yet</Badge>}
            {r.reason && <span className="text-sm text-ad-muted">Private reason: {r.reason}</span>}
            {r.message && <span className="text-sm text-ad-muted">Message to customers: “{r.message}”</span>}
          </span>
        );
      },
    },
    { key: "open", header: "Now", cell: (r) => <Badge tone={r.is_open ? "green" : "neutral"}>{r.is_open ? "Open" : "Closed"}</Badge> },
    {
      key: "reach",
      header: "Reach",
      cell: (r) => {
        const map = mapLink(r);
        return (
          <span className="flex flex-wrap items-center gap-2">
            {r.phone ? (
              <a className={adButton({ variant: "secondary", size: "sm" })} href={`tel:${r.phone}`} aria-label={`Call ${r.name}, ${r.phone}`}>
                Call <span className="ad-num text-ad-muted">{r.phone}</span>
              </a>
            ) : (
              <span className="text-sm text-ad-muted">No number</span>
            )}
            {map && (
              <a className={adButton({ variant: "quiet", size: "sm" })} href={map} target="_blank" rel="noreferrer" aria-label={`Map of ${r.name}`}>
                Map
              </a>
            )}
          </span>
        );
      },
    },
  ];

  if (areas.isPending) return <Skeleton label="Loading areas" lines={5} />;
  if (areas.isError) return <ErrorState message="Areas could not be loaded." onRetry={() => void areas.refetch()} />;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Today's shops"
        description="Who checked in, who is open now, and who hasn't answered."
        actions={area && <PauseArea area={area} />}
      >
          <label className="flex items-center gap-2 text-ad-muted">
            Area
            <Select className="w-auto" value={String(areaId ?? "")} onChange={(e) => go({ area: e.target.value })}>
              {areas.data.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.paused ? " (paused)" : ""}
                </option>
              ))}
            </Select>
          </label>
      </PageHeader>
      {area?.paused && (
        <p role="status" className="rounded-xl bg-ad-red-soft px-4 py-3 font-semibold text-ad-red">
          Ordering in {area.name} is paused. Customers see: “{area.pause_reason}”
        </p>
      )}
      {shops.data && rows.length > 0 && (
        <p className="text-[17px] text-ad-muted">
          <strong className="ad-num text-ad-ink">{filterRows(rows, "open").length}</strong> of{" "}
          <strong className="ad-num text-ad-ink">{rows.length}</strong> shops open now.{" "}
          {silent > 0 ? (
            <span className="text-ad-amber-ink">
              {silent} {silent === 1 ? "hasn't" : "haven't"} checked in.
            </span>
          ) : (
            "Every shop has checked in."
          )}
        </p>
      )}
      <Tabs
        label="Show"
        value={filter}
        onChange={(value) => go({ show: value })}
        tabs={[
          { value: "silent", label: "No answer yet", count: silent },
          { value: "open", label: "Open now" },
          { value: "closed", label: "Closed" },
          { value: "all", label: "All" },
        ]}
      />
      {shops.isPending ? (
        <Skeleton label="Loading shops" lines={5} />
      ) : shops.isError ? (
        <ErrorState message="Shops could not be loaded." onRetry={() => void shops.refetch()} />
      ) : (
        <Table
          caption={`Shops in ${area?.name ?? "this area"} today`}
          prefKey="shops-today"
          rows={filterRows(rows, filter)}
          columns={columns}
          rowKey={(r) => r.id}
          rowLabel={(r) => r.name}
          empty={
            rows.length === 0
              ? "No shops in this area."
              : filter === "silent"
                ? "Every shop has checked in."
                : "No shops match."
          }
        />
      )}
    </div>
  );
}
