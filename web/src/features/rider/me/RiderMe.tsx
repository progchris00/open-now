"use client";

/**
 * UI41-4: Me (Account before). The profile leads; then grouped settings
 * (look, directions, alerts, customer mode), help, and sign out. Documents
 * sit beside it on desktop and under the profile on phones.
 */
import { Bell, ChevronRight, LogOut, MapPin, MessageCircle, Star } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { useRiderRating } from "@/api/reviews";
import { useRiderMe } from "@/api/rider";
import { Field, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { AlertSettings } from "@/features/merchant/AlertSettings";
import { CustomerModeSwitch } from "@/features/shell/CustomerModeSwitch";
import { cn } from "@/lib/cn";
import { MAP_APPS, type MapApp, readMapApp, saveMapApp } from "@/lib/directions";

import { RiderColumns } from "../kit/layout";
import { setThemeChoice, type ThemeChoice, useThemeChoice } from "../kit/theme";
import { StatusPill } from "../ui";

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

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = `group-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="px-1 text-sm font-bold text-muted">
        {title}
      </h2>
      <div className="grid divide-y divide-line overflow-hidden rounded-card bg-surface">{children}</div>
    </section>
  );
}

function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-5 py-4", className)}>{children}</div>;
}

function LinkRow({ href, icon, label, hint }: { href: string; icon: ReactNode; label: string; hint?: string }) {
  return (
    <Link href={href} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-canvas">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">{icon}</span>
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-muted" />
    </Link>
  );
}

const LOOKS: [ThemeChoice, string][] = [
  ["system", "Follow my phone"],
  ["day", "Day"],
  ["night", "Night ride"],
];

function LookChoice() {
  const choice = useThemeChoice();
  return (
    <div className="grid gap-2.5">
      <p id="look-label" className="font-semibold">
        Look
      </p>
      <div role="radiogroup" aria-labelledby="look-label" className="grid grid-cols-3 gap-1 rounded-full bg-canvas p-1">
        {LOOKS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={choice === value}
            onClick={() => setThemeChoice(value)}
            className={cn(
              "min-h-12 rounded-full px-1.5 text-[0.8125rem] leading-tight font-bold sm:text-sm",
              choice === value ? "bg-brand text-on-fill" : "text-muted hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>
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

function Doc({ label, done, doneText = "Received" }: { label: string; done: boolean; doneText?: string }) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 px-5 py-3">
      <span className="font-medium">{label}</span>
      <StatusPill tone={done ? "green" : "amber"}>{done ? doneText : "Missing"}</StatusPill>
    </li>
  );
}

export function RiderMe() {
  const rider = useRiderMe();
  const me = useMe();
  const signOut = useSignOut();
  // C9: only the rider (and admins) see the rider's rating.
  const rating = useRiderRating();

  if (rider.isPending || me.isPending) return <LoadingState />;
  if (rider.isError || !rider.data) {
    return <ErrorState message="Your account could not be loaded." onRetry={() => void rider.refetch()} />;
  }
  const data = rider.data;
  const [statusText, statusTone] = STATUS[data.status ?? ""] ?? [data.status ?? "", "neutral"];
  const missing = !data.has_license || !data.has_selfie || !data.orientation_done;

  const documents = (
    <section aria-labelledby="docs-heading" className="grid gap-2">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 id="docs-heading" className="text-sm font-bold text-muted">
          Documents
        </h2>
        {missing && data.status !== "approved" && (
          <Link href="/rider" className="text-sm font-semibold text-brand">
            Finish sign-up
          </Link>
        )}
      </div>
      <ul aria-label="Documents" className="grid divide-y divide-line overflow-hidden rounded-card bg-surface">
        <Doc label="Driver's license" done={Boolean(data.has_license)} />
        <Doc label="Selfie" done={Boolean(data.has_selfie)} />
        <Doc label="Orientation video" done={Boolean(data.orientation_done)} doneText="Done" />
      </ul>
    </section>
  );

  return (
    <RiderColumns aside={documents}>
      <section aria-labelledby="profile-name" className="flex items-center gap-4 pt-1">
        <span aria-hidden="true" className="grid size-[4.5rem] shrink-0 place-items-center rounded-full bg-brand text-2xl font-extrabold text-on-fill">
          {initials(data.name || "")}
        </span>
        <div className="grid min-w-0 gap-1">
          <h1 id="profile-name" className="text-[1.625rem] leading-tight font-extrabold break-words">
            {data.name || "Not set"}
          </h1>
          <p className="r-num text-[0.9375rem] text-muted">{me.data?.mobile ?? ""}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <StatusPill tone={statusTone}>{statusText}</StatusPill>
            <span className="inline-flex items-center gap-1 text-muted">
              <MapPin aria-hidden="true" className="size-4" />
              {data.area_name}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold">
              <Star aria-hidden="true" className="size-4 fill-sodium text-sodium" />
              {rating.data?.average ? (
                <>
                  <span className="r-num">{rating.data.average}</span>
                  <span className="r-num font-normal text-muted">{`(${rating.data.count})`}</span>
                </>
              ) : (
                <span className="font-normal text-muted">No ratings yet</span>
              )}
            </span>
          </div>
        </div>
      </section>

      <Group title="Ride settings">
        <Row>
          <LookChoice />
        </Row>
        <Row>
          <MapAppChoice />
        </Row>
        {/* UI20-2: a chime and desktop notifications for offers and messages. */}
        <Row>
          <AlertSettings who="rider" />
        </Row>
      </Group>

      <Group title="Help and updates">
        <LinkRow href="/rider/support" icon={<MessageCircle aria-hidden="true" className="size-5" />} label="Openow support" hint="Chat with the Openow team" />
        <LinkRow href="/rider/notifications" icon={<Bell aria-hidden="true" className="size-5" />} label="Notifications" hint="Offers, orders and money updates" />
      </Group>

      <Group title="Account">
        <Row>
          <CustomerModeSwitch />
        </Row>
      </Group>

      <button
        type="button"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
        className="flex min-h-14 items-center justify-center gap-2 rounded-card bg-surface font-bold text-danger hover:bg-danger-soft disabled:opacity-50"
      >
        <LogOut aria-hidden="true" className="size-5" />
        Sign out
      </button>
    </RiderColumns>
  );
}
