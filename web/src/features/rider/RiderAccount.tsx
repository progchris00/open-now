"use client";

/**
 * R3 Account: the rider's name, number, area, status, documents and
 * orientation, the online switch and sign out.
 */
import Link from "next/link";
import { useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { useRiderRating } from "@/api/reviews";
import { useGoOffline, useRiderMe } from "@/api/rider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertSettings } from "@/features/merchant/AlertSettings";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Select } from "@/components/ui/field";
import { MAP_APPS, type MapApp, readMapApp, saveMapApp } from "@/lib/directions";
import { CustomerModeSwitch } from "@/features/shell/CustomerModeSwitch";
import { ErrorState, LoadingState } from "@/components/ui/states";

const STATUS: Record<string, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  paused: "Paused",
  disabled: "Disabled",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-bold">{children}</dd>
    </div>
  );
}

export function RiderAccount() {
  const confirm = useConfirm();
  const rider = useRiderMe();
  const me = useMe();
  const offline = useGoOffline();
  const signOut = useSignOut();
  // C9: only the rider (and admins) see the rider's rating.
  const rating = useRiderRating();

  if (rider.isPending || me.isPending) return <LoadingState />;
  if (rider.isError || !rider.data) {
    return (
      <ErrorState message="Your account could not be loaded." onRetry={() => void rider.refetch()} />
    );
  }
  const data = rider.data;

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      <h1 className="text-2xl font-bold">Account</h1>
      <Card>
        <CustomerModeSwitch />
      </Card>
      {/* UI20-2: a chime and desktop notifications for offers and messages. */}
      <Card>
        <AlertSettings who="rider" />
      </Card>
      <Card className="grid gap-2">
        <dl>
          <Row label="Name">{data.name || "Not set"}</Row>
          <Row label="Mobile">{me.data?.mobile ?? ""}</Row>
          <Row label="Area">{data.area_name}</Row>
          <Row label="Status">{STATUS[data.status ?? ""] ?? data.status}</Row>
          <Row label="Your rating">
            {rating.data?.average ? `★ ${rating.data.average} (${rating.data.count})` : "No ratings yet"}
          </Row>
        </dl>
      </Card>
      <Card>
        <MapAppChoice />
      </Card>
      <Card className="grid gap-1 text-sm">
        <h2 className="mb-1 font-bold">Documents</h2>
        <p>License: {data.has_license ? "received" : "missing"}</p>
        <p>Selfie: {data.has_selfie ? "received" : "missing"}</p>
        <p>Orientation video: {data.orientation_done ? "done" : "not done"}</p>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-bold">Deliveries</span>
          <Badge tone={data.online ? "good" : "neutral"}>{data.online ? "Online" : "Offline"}</Badge>
        </div>
        {data.online ? (
          <Button variant="secondary" disabled={offline.isPending} onClick={async () => {
            const answer = await confirm({
              title: "Go offline?",
              body: "You won't get new offers. Finish any delivery you have first.",
              confirmLabel: "Go offline",
            });
            if (answer.ok) offline.mutate(undefined);
          }}>
            Go offline
          </Button>
        ) : (
          <Link href="/rider" className={buttonVariants({ variant: "secondary" })}>
            Go online
          </Link>
        )}
      </Card>
      <Button variant="ghost" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
        Sign out
      </Button>
    </div>
  );
}

/** R4: which map app "Start directions" opens. */
function MapAppChoice() {
  const [app, setApp] = useState<MapApp>(() => readMapApp());
  return (
    <Field label="Directions open in">
      <Select
        value={app}
        onChange={(event) => {
          const value = event.target.value as MapApp;
          setApp(value);
          saveMapApp(value);
        }}
      >
        {MAP_APPS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}
