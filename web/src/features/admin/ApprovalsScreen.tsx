"use client";

/**
 * A2 Approvals (S3-19.2): shops waiting for approval with their valid ID,
 * approve; pause, disable or restore any shop with a reason. Desktop: the
 * waiting shops beside the other shops.
 */
import { useConfirm } from "@/components/ui/confirm";
import { useState } from "react";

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
  useSetShopStatus,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

import { PaymentQrApprovals } from "./PaymentQrApprovals";
import { ShopDocuments } from "./ShopDocuments";
import { StaffPanel } from "./StaffPanel";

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
  return (
    <article className="grid gap-3 rounded-card border border-line bg-surface p-4 md:grid-cols-[10rem_minmax(0,1fr)]">
      {shop.has_id_photo ? (
        <DocumentViewer
          documents={[{ src: idPhotoUrl(shop.id), label: `Valid ID of ${shop.name}` }]}
        />
      ) : (
        <p className="grid h-28 place-items-center rounded-control bg-placeholder text-sm text-ink">
          No ID photo yet.
        </p>
      )}
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">{shop.name}</h3>
          <Badge tone={waiting ? "warning" : shop.status === "approved" ? "good" : "danger"}>
            {shop.status}
          </Badge>
        </div>
        <p className="text-sm text-muted">
          {shop.category} · {shop.area_name}, {shop.barangay} · {shop.landmark}
        </p>
        <p className="text-sm">
          <a className="underline" href={`tel:${shop.owner_mobile}`}>
            {shop.owner_mobile}
          </a>
        </p>
        {approve.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(approve.error, "The shop could not be approved.")}
          </p>
        )}
        <div className="mt-1 flex gap-2">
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

function RiderCard({ rider }: { rider: AdminRider }) {
  const approve = useApproveRider();
  const confirm = useConfirm();
  const ready = rider.has_license && rider.has_selfie && rider.orientation_done;
  return (
    <article className="grid gap-3 rounded-card border border-line bg-surface p-4 md:grid-cols-[10rem_10rem_minmax(0,1fr)]">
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
            className="grid h-28 place-items-center rounded-control bg-placeholder text-sm text-ink"
          >
            No {kind} yet.
          </p>
        ),
      )}
      <div className="grid gap-1">
        <h3 className="font-bold">{rider.name || "No name yet"}</h3>
        <a className="text-sm underline" href={`tel:${rider.mobile}`}>
          {rider.mobile}
        </a>
        <p className="text-sm text-muted">
          {rider.area_name} · orientation {rider.orientation_done ? "done" : "not done"}
        </p>
        {approve.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(approve.error, "The rider could not be approved.")}
          </p>
        )}
        <Button
          size="sm"
          className="justify-self-start"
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
      </div>
    </article>
  );
}

function WaitingRiders() {
  const riders = useAdminRiders();
  const waiting = (riders.data ?? []).filter((rider) => rider.status === "pending");
  return (
    <section aria-label={`Riders waiting (${waiting.length})`} className="grid gap-3">
      <h2 className="font-bold">Riders waiting ({waiting.length})</h2>
      {riders.isError && <ErrorState message="Riders could not be loaded." />}
      {riders.data && waiting.length === 0 && <EmptyState title="No riders waiting." />}
      {waiting.map((rider) => (
        <RiderCard key={rider.id} rider={rider} />
      ))}
    </section>
  );
}

export function ApprovalsScreen() {
  const shops = useAdminShops();
  if (shops.isPending) return <LoadingState />;
  if (shops.isError) {
    return <ErrorState message="Shops could not be loaded." onRetry={() => void shops.refetch()} />;
  }
  const waiting = shops.data.filter((shop) => shop.status === "pending");
  const others = shops.data.filter((shop) => shop.status !== "pending");

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">Approvals</h1>
      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <section aria-label={`Waiting for approval (${waiting.length})`} className="grid gap-3">
          <h2 className="font-bold">Waiting for approval ({waiting.length})</h2>
          {waiting.length === 0 && <EmptyState title="Nothing waiting." />}
          {waiting.map((shop) => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </section>
        <WaitingRiders />
        <PaymentQrApprovals />
        <section aria-label={`All other shops (${others.length})`} className="grid gap-3">
          <h2 className="font-bold">All other shops ({others.length})</h2>
          {others.map((shop) => (
            <ShopCard key={shop.id} shop={shop} />
          ))}
        </section>
      </div>
    </div>
  );
}
