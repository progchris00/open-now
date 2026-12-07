"use client";

/**
 * A2 Approvals (S3-19.2): shops waiting for approval with their valid ID,
 * approve; pause, disable or restore any shop with a reason. Desktop: the
 * waiting shops beside the other shops.
 * UI3-5: one page header with jump links and counts, list sections as
 * cards, statuses in words, preset reasons, and a rider checklist that says
 * what is still missing.
 */
import { Bike, Check, MapPin, Phone, Store, X } from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  type AdminRider,
  type AdminShop,
  idPhotoUrl,
  riderPhotoUrl,
  useAdminRiders,
  useApproveRider,
  type ShopStatusChange,
  useAdminShops,
  useApproveShop,
  usePendingPaymentQrs,
  useSetShopStatus,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { PaymentQrApprovals } from "./PaymentQrApprovals";
import { ShopDocuments } from "./ShopDocuments";
import { StaffPanel } from "./StaffPanel";
import { PageHeader } from "./ui/PageHeader";

const SHOP_STATUS: Record<string, [string, "warning" | "good" | "danger"]> = {
  pending: ["Waiting", "warning"],
  approved: ["Approved", "good"],
  paused: ["Paused", "warning"],
  disabled: ["Disabled", "danger"],
};

/** Reasons admins give most; the box stays free text. */
const STATUS_REASONS = ["Unpaid bill", "Documents expired", "Customer complaints", "Owner asked to pause"];

function ListSection({
  id,
  label,
  title,
  count,
  icon,
  empty,
  children,
}: {
  id: string;
  label: string;
  title: string;
  count: number;
  icon: ReactNode;
  empty?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={label} className="grid scroll-mt-24 content-start gap-3">
      <h2 className="flex items-center gap-2 text-heading">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-control bg-brand-soft text-brand-strong">
          {icon}
        </span>
        {title} <span className="text-muted tabular-nums">({count})</span>
      </h2>
      {count === 0 && empty ? (
        <p role="status" className="rounded-card border border-line bg-surface px-5 py-6 text-muted">
          {empty}
        </p>
      ) : (
        children
      )}
    </section>
  );
}

function StatusDialog({ shop, onClose }: { shop: AdminShop; onClose: () => void }) {
  const setStatus = useSetShopStatus();
  const [status, setValue] = useState<ShopStatusChange["status"]>("paused");
  const [reason, setReason] = useState("");
  return (
    <Dialog title={`Change ${shop.name}`} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setStatus.mutate({ id: shop.id, body: { status, reason } }, { onSuccess: onClose });
        }}
      >
        <Field label="New status">
          <Select
            value={status}
            onChange={(event) => setValue(event.target.value as ShopStatusChange["status"])}
          >
            <option value="paused">Paused (can come back)</option>
            <option value="disabled">Disabled</option>
            <option value="approved">Approved (restore)</option>
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
          {STATUS_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={reason === preset}
              onClick={() => setReason(preset)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-bold",
                reason === preset ? "border-brand bg-brand text-on-fill" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              {preset}
            </button>
          ))}
        </div>
        <Field label="Reason">
          <Input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {setStatus.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(setStatus.error, "The change could not be saved.")}
          </p>
        )}
        <Button type="submit" disabled={setStatus.isPending}>
          Save
        </Button>
      </form>
    </Dialog>
  );
}

function ShopCard({ shop }: { shop: AdminShop }) {
  const approve = useApproveShop();
  const confirm = useConfirm();
  const [changing, setChanging] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const waiting = shop.status === "pending";
  const [label, tone] = SHOP_STATUS[shop.status ?? "pending"] ?? [shop.status ?? "", "warning"];
  return (
    <article className="grid gap-4 rounded-card border border-line bg-surface p-4 md:grid-cols-[9rem_minmax(0,1fr)] xl:p-5">
      {shop.has_id_photo ? (
        <DocumentViewer
          documents={[{ src: idPhotoUrl(shop.id), label: `Valid ID of ${shop.name}` }]}
        />
      ) : (
        <p className="grid h-28 place-items-center rounded-control border border-dashed border-field bg-canvas text-sm text-muted">
          No ID photo yet.
        </p>
      )}
      <div className="grid content-start gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-heading">{shop.name}</h3>
          <Badge tone={tone} dot>
            {label}
          </Badge>
        </div>
        <p className="flex items-start gap-1.5 text-sm text-muted">
          <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {shop.category} · {shop.area_name}, {shop.barangay}
            {shop.landmark ? ` · ${shop.landmark}` : ""}
          </span>
        </p>
        <p className="flex items-center gap-1.5 text-sm">
          <Phone aria-hidden="true" className="size-4 shrink-0 text-muted" />
          <a className="font-bold text-brand underline-offset-2 hover:underline" href={`tel:${shop.owner_mobile}`}>
            {shop.owner_mobile}
          </a>
        </p>
        {approve.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(approve.error, "The shop could not be approved.")}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {waiting && (
            <Button
              size="sm"
              disabled={!shop.has_id_photo || approve.isPending}
              onClick={async () => {
                const answer = await confirm({
                  title: `Approve ${shop.name}?`,
                  body: "The shop goes live for customers in its area.",
                  confirmLabel: "Approve shop",
                });
                if (answer.ok) approve.mutate(shop.id);
              }}
            >
              Approve
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setChanging(true)}>
            Pause or disable
          </Button>
          {!waiting && (
            <Button size="sm" variant="secondary" onClick={() => setStaffOpen(!staffOpen)}>
              {staffOpen ? "Hide staff" : "Staff"}
            </Button>
          )}
        </div>
        <ShopDocuments shop={shop} />
        {staffOpen && <StaffPanel shopId={shop.id} shopName={shop.name} />}
      </div>
      {changing && <StatusDialog shop={shop} onClose={() => setChanging(false)} />}
    </article>
  );
}

const CHECKS = [
  ["has_license", "License photo", "License photo missing", "license photo"],
  ["has_selfie", "Selfie", "Selfie missing", "selfie"],
  ["orientation_done", "Orientation done", "Orientation not done", "orientation"],
] as const;

function RiderCard({ rider }: { rider: AdminRider }) {
  const approve = useApproveRider();
  const confirm = useConfirm();
  const missing = CHECKS.filter(([key]) => !rider[key]).map(([, , , short]) => short);
  const ready = missing.length === 0;
  return (
    <article className="grid gap-4 rounded-card border border-line bg-surface p-4 md:grid-cols-[8rem_8rem_minmax(0,1fr)] xl:p-5">
      {(["selfie", "license"] as const).map((kind) =>
        (kind === "selfie" ? rider.has_selfie : rider.has_license) ? (
          <DocumentViewer
            key={kind}
            documents={[
              {
                src: riderPhotoUrl(rider.id, kind),
                label: `${kind === "selfie" ? "Selfie" : "License"} of ${rider.mobile}`,
              },
            ]}
          />
        ) : (
          <p
            key={kind}
            className="grid h-28 place-items-center rounded-control border border-dashed border-field bg-canvas text-sm text-muted"
          >
            No {kind} yet.
          </p>
        ),
      )}
      <div className="grid content-start gap-1.5">
        <h3 className="text-heading">{rider.name || "No name yet"}</h3>
        <p className="flex items-center gap-1.5 text-sm">
          <Phone aria-hidden="true" className="size-4 shrink-0 text-muted" />
          <a className="font-bold text-brand underline-offset-2 hover:underline" href={`tel:${rider.mobile}`}>
            {rider.mobile}
          </a>
          <span className="text-muted">· {rider.area_name}</span>
        </p>
        <ul aria-label="Checklist" className="mt-1 grid gap-1 text-sm">
          {CHECKS.map(([key, done, notDone]) => (
            <li key={key} className={cn("flex items-center gap-1.5", rider[key] ? "text-ink" : "font-bold text-warning")}>
              {rider[key] ? (
                <Check aria-hidden="true" className="size-4 text-brand" />
              ) : (
                <X aria-hidden="true" className="size-4" />
              )}
              {rider[key] ? done : notDone}
            </li>
          ))}
        </ul>
        {approve.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(approve.error, "The rider could not be approved.")}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            disabled={!ready || approve.isPending}
            onClick={async () => {
              const answer = await confirm({
                title: "Approve this rider?",
                body: "They can go online and take deliveries.",
                confirmLabel: "Approve rider",
              });
              if (answer.ok) approve.mutate(rider.id);
            }}
          >
            Approve rider
          </Button>
          {!ready && <p className="text-sm text-muted">Waiting for: {missing.join(", ")}</p>}
        </div>
      </div>
    </article>
  );
}

function WaitingRiders() {
  const riders = useAdminRiders();
  const waiting = (riders.data ?? []).filter((rider) => rider.status === "pending");
  return (
    <ListSection
      id="riders-waiting"
      label={`Riders waiting (${waiting.length})`}
      title="Riders waiting"
      count={waiting.length}
      icon={<Bike className="size-4" />}
      empty={riders.data ? "No riders waiting." : undefined}
    >
      {riders.isError && <ErrorState message="Riders could not be loaded." />}
      {waiting.map((rider) => (
        <RiderCard key={rider.id} rider={rider} />
      ))}
    </ListSection>
  );
}

function JumpLink({ href, label, count }: { href: string; label: string; count?: number }) {
  return (
    <a
      href={href}
      className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-bold hover:bg-canvas"
    >
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "rounded-full px-1.5 text-xs tabular-nums",
            count > 0 ? "bg-warning-soft text-warning" : "bg-canvas text-muted",
          )}
        >
          {count}
        </span>
      )}
    </a>
  );
}

export function ApprovalsScreen() {
  const shops = useAdminShops();
  const riders = useAdminRiders();
  const qrs = usePendingPaymentQrs();
  if (shops.isPending) return <LoadingState skeleton />;
  if (shops.isError) {
    return <ErrorState message="Shops could not be loaded." onRetry={() => void shops.refetch()} />;
  }
  const waiting = shops.data.filter((shop) => shop.status === "pending");
  const others = shops.data.filter((shop) => shop.status !== "pending");
  const ridersWaiting = riders.data?.filter((rider) => rider.status === "pending").length;

  return (
    <div className="grid gap-8">
      <PageHeader title="Approvals" description="Review new shops and riders, and change any shop's status with a reason.">
        <nav aria-label="On this page" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <JumpLink href="#shops-waiting" label="Shops waiting" count={waiting.length} />
          <JumpLink href="#riders-waiting" label="Riders waiting" count={ridersWaiting} />
          {Boolean(qrs.data?.length) && <JumpLink href="#payment-qrs" label="Payment QRs" count={qrs.data?.length} />}
          <JumpLink href="#all-shops" label="All shops" count={others.length} />
        </nav>
      </PageHeader>
      <div className="grid gap-8 xl:grid-cols-2 xl:items-start">
        <ListSection
          id="shops-waiting"
          label={`Waiting for approval (${waiting.length})`}
          title="Shops waiting"
          count={waiting.length}
          icon={<Store className="size-4" />}
          empty="Nothing waiting."
        >
          {waiting.map((shop) => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </ListSection>
        <WaitingRiders />
        <div id="payment-qrs" className="scroll-mt-24 xl:col-span-2 empty:hidden">
          <PaymentQrApprovals />
        </div>
        <div className="xl:col-span-2">
          <ListSection
            id="all-shops"
            label={`All other shops (${others.length})`}
            title="All shops"
            count={others.length}
            icon={<Store className="size-4" />}
            empty="No other shops yet."
          >
            <div className="grid gap-3 xl:grid-cols-2">
              {others.map((shop) => (
                <ShopCard key={shop.id} shop={shop} />
              ))}
            </div>
          </ListSection>
        </div>
      </div>
    </div>
  );
}
