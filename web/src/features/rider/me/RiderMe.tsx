"use client";

/**
 * UI41-4: Me (Account before). The profile leads; then grouped settings
 * (look, directions, alerts, customer mode), help, and sign out. Documents
 * sit beside it on desktop and under the profile on phones.
 */
import { Bell, ChevronRight, Headset, LogOut, MapPin, Star } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { useRiderRating } from "@/api/reviews";
import { useRiderEarnings, useRiderMe } from "@/api/rider";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { AlertSettings } from "@/features/merchant/AlertSettings";
import { CustomerModeSwitch } from "@/features/shell/CustomerModeSwitch";
import { cn } from "@/lib/cn";
import { MAP_APPS, type MapApp, readMapApp, saveMapApp } from "@/lib/directions";

import { DocumentManager } from "./DocumentManager";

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
      <div className="grid content-start divide-y divide-line overflow-hidden rounded-card bg-surface">{children}</div>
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

/** UI44-1: one full-width row per choice, stacked; the whole row is the target. */
function ChoiceRows<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = options[(index + step + options.length) % options.length];
    onChange(next.value);
    (event.currentTarget.parentElement?.children[(index + step + options.length) % options.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="grid gap-2.5">
      <p id={id} className="font-semibold">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-1 gap-2">
        {options.map((option, index) => {
          const on = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              aria-labelledby={`${id}-${option.value}-name`}
              aria-describedby={option.hint ? `${id}-${option.value}` : undefined}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKey(event, index)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-control border px-4 py-2.5 text-left",
                on ? "border-brand bg-brand-soft/60" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", on ? "border-brand" : "border-field")}
              >
                {on && <span className="size-2.5 rounded-full bg-brand" />}
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span id={`${id}-${option.value}-name`} className="font-semibold">
                  {option.label}
                </span>
                {option.hint && (
                  <span id={`${id}-${option.value}`} className="text-sm text-muted">
                    {option.hint}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** R4: which map app "Start directions" opens. */
function MapAppChoice() {
  const [app, setApp] = useState<MapApp>(() => readMapApp());
  return (
    <ChoiceRows
      label="Directions open in"
      options={MAP_APPS}
      value={app}
      onChange={(value) => {
        setApp(value);
        saveMapApp(value);
      }}
    />
  );
}

export function RiderMe() {
  const rider = useRiderMe();
  const me = useMe();
  const signOut = useSignOut();
  // C9: only the rider (and admins) see the rider's rating.
  const rating = useRiderRating();
  const earnings = useRiderEarnings();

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
      {/* UI78: view, replace or delete; a change goes back to Openow for review. UI79: one section. */}
      <DocumentManager rider={data} showOrientation />
    </section>
  );

  return (
    // UI82: one column, documents under the profile (blockers first); desktop pairs cards instead of a side rail.
    <div data-me-page className="mx-auto grid w-full max-w-[40rem] grid-cols-[minmax(0,1fr)] content-start gap-6 lg:max-w-[56rem]">
      {/* UI84-6: the rider card: who they are and their numbers, on the dark anchor colour
          (white 14.8:1, mint 8.9:1 on #0b2a1d). */}
      <section
        aria-labelledby="profile-name"
        data-rider-card=""
        className="m-rise grid gap-5 rounded-card bg-[#0b2a1d] p-5 text-white shadow-float sm:p-6"
      >
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-[4.5rem] shrink-0 place-items-center rounded-full bg-[#8ee0b6] text-2xl font-extrabold text-[#0b2a1d] ring-4 ring-white/10"
          >
            {initials(data.name || "")}
          </span>
          <div className="grid min-w-0 gap-1">
            <h1 id="profile-name" className="text-[1.625rem] leading-tight font-extrabold break-words">
              {data.name || "Not set"}
            </h1>
            <p className="r-num text-[0.9375rem] text-[#a9cdb9]">{me.data?.mobile ?? ""}</p>
            <span
              className={cn(
                "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold",
                statusTone === "green"
                  ? "bg-[#8ee0b6]/15 text-[#8ee0b6]"
                  : statusTone === "red"
                    ? "bg-[#f2948a]/15 text-[#f2948a]"
                    : "bg-[#f0be6a]/15 text-[#f0be6a]",
              )}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {statusText}
            </span>
          </div>
        </div>
        <ul aria-label="Your numbers" className="grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
          <li className="grid gap-0.5">
            <span className="flex items-center gap-1 text-[1.375rem] leading-tight font-extrabold">
              <Star aria-hidden="true" className="size-4 fill-sodium text-sodium" />
              <span className="r-num">{rating.data?.average ? rating.data.average : "New"}</span>
              {rating.data?.count ? <span className="r-num text-[0.8125rem] font-semibold text-[#a9cdb9]">{`(${rating.data.count})`}</span> : null}
            </span>
            <span className="text-[0.8125rem] text-[#a9cdb9]">Rating</span>
          </li>
          <li className="grid gap-0.5">
            <span className="r-num text-[1.375rem] leading-tight font-extrabold">{earnings.data?.month.deliveries ?? "–"}</span>
            <span className="text-[0.8125rem] text-[#a9cdb9]">Deliveries this month</span>
          </li>
          <li className="grid min-w-0 gap-0.5">
            <span className="flex min-w-0 items-center gap-1 text-[1.125rem] leading-tight font-extrabold">
              <MapPin aria-hidden="true" className="size-4 shrink-0 text-[#8ee0b6]" />
              <span className="truncate">{data.area_name}</span>
            </span>
            <span className="text-[0.8125rem] text-[#a9cdb9]">Area</span>
          </li>
        </ul>
      </section>

      {documents}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2 xl:items-start">
        <Group title="Ride settings">
          {/* UI59: day or night is the icon in the header, not a section here. */}
          <Row>
            <MapAppChoice />
          </Row>
          {/* UI20-2: a chime and desktop notifications for offers and messages. */}
          <Row>
            <AlertSettings who="rider" />
          </Row>
        </Group>

        {/* UI82: help, account and sign out share the right column on wide screens. */}
        <div className="grid content-start gap-6">
          <Group title="Help and updates">
            <LinkRow href="/rider/support" icon={<Headset aria-hidden="true" className="size-5" />} label="Customer service" hint="Chat with the Openow team" />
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
        </div>
      </div>
    </div>
  );
}
