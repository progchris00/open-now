"use client";

/**
 * R3 Account: the rider's name, number, area, status, documents and
 * orientation, the online switch and sign out.
 */
import { LogOut, MapPin, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { useRiderRating } from "@/api/reviews";
import { useRiderMe } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { AlertSettings } from "@/features/merchant/AlertSettings";
import { Field, Select } from "@/components/ui/field";
import { MAP_APPS, type MapApp, readMapApp, saveMapApp } from "@/lib/directions";
import { CustomerModeSwitch } from "@/features/shell/CustomerModeSwitch";
import { ErrorState, LoadingState } from "@/components/ui/states";

import { HeroCard, StatusPill } from "./ui";

const STATUS: Record<string, [string, "green" | "amber" | "neutral" | "red"]> = {
  pending: ["Waiting for approval", "amber"],
  approved: ["Approved", "green"],
  paused: ["Paused", "amber"],
  disabled: ["Disabled", "red"],
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "R";

function Doc({ label, done, doneText = "Received" }: { label: string; done: boolean; doneText?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span>{label}</span>
      <StatusPill tone={done ? "green" : "amber"}>{done ? doneText : "Missing"}</StatusPill>
    </li>
  );
}

export function RiderAccount() {
  const rider = useRiderMe();
  const me = useMe();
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
  const [statusText, statusTone] = STATUS[data.status ?? ""] ?? [data.status ?? "", "neutral"];
  const missing = !data.has_license || !data.has_selfie || !data.orientation_done;

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      {/* UI38-4: a profile header leads. */}
      <HeroCard>
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="r-display grid size-16 shrink-0 place-items-center rounded-full bg-brand-soft text-xl font-bold text-brand-strong"
          >
            {initials(data.name || "")}
          </span>
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl leading-tight font-bold break-words">{data.name || "Not set"}</h1>
            <p className="r-num text-sm text-muted">{me.data?.mobile ?? ""}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusPill tone={statusTone}>{statusText}</StatusPill>
              <span className="inline-flex items-center gap-1 text-muted">
                <MapPin aria-hidden="true" className="size-3.5" />
                <span>{data.area_name}</span>
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-control bg-canvas px-3 py-2.5 text-sm">
          <span className="text-muted">Your rating</span>
          <span className="inline-flex items-center gap-1 font-semibold">
            {rating.data?.average ? (
              <>
                <Star aria-hidden="true" className="size-4 fill-current text-warning" />
                <span className="r-num">
                  {rating.data.average} ({rating.data.count})
                </span>
              </>
            ) : (
              "No ratings yet"
            )}
          </span>
        </div>
      </HeroCard>

      <section aria-labelledby="docs-heading" className="grid gap-1 rounded-card border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="docs-heading" className="text-base font-semibold">
            Documents
          </h2>
          {missing && data.status !== "approved" && (
            <Link href="/rider" className="text-sm font-semibold text-brand">
              Finish sign-up
            </Link>
          )}
        </div>
        <ul aria-label="Documents" className="divide-y divide-line">
          <Doc label="Driver's license" done={Boolean(data.has_license)} />
          <Doc label="Selfie" done={Boolean(data.has_selfie)} />
          <Doc label="Orientation video" done={Boolean(data.orientation_done)} doneText="Done" />
        </ul>
      </section>

      {/* UI20-2: a chime and desktop notifications for offers and messages. */}
      <section className="rounded-card border border-line bg-surface p-4">
        <AlertSettings who="rider" />
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <MapAppChoice />
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <CustomerModeSwitch />
      </section>

      <Button
        variant="ghost"
        className="justify-self-center text-danger"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        <LogOut aria-hidden="true" className="size-4" />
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
