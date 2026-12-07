"use client";

/**
 * A9 Settings (S4-10.1, UI3-1): every amount, limit and timer is a setting an
 * admin can change without code. Settings sit in groups with a plain label,
 * the server's description and their unit; search (or "/") and the group
 * chips find one among ~95. On/off settings are switches. Cash-only payment is
 * shown but locked. The server checks each value; its rule shows on the row.
 */
import { Check, Lock, RotateCcw, Search, X } from "lucide-react";
import { type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";

import { type Setting, useSettings, useUpdateSetting } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Input, UnitInput } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";

import { describeKey, formatValue, type GroupId, GROUPS, LOCKED, unitOf } from "./settings/catalog";

type Row = { setting: Setting; group: GroupId; label: string };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SAVED_MS = 3_000;

const changedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });

/** True when an admin (not the seed) changed the setting in the last 7 days. */
function changedThisWeek(setting: Setting, now: number): boolean {
  return setting.updated_by !== null && now - new Date(setting.updated_at).getTime() < WEEK_MS;
}

function SettingRow({ row }: { row: Row }) {
  const { setting, label } = row;
  const update = useUpdateSetting();
  const confirm = useConfirm();
  const labelId = useId();
  const server = String(setting.value ?? "");
  const [value, setValue] = useState(server);
  // The value just saved stays the baseline until the server's value changes.
  const [savedAs, setSavedAs] = useState<{ server: unknown; value: string } | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const locked = LOCKED[setting.key];
  const boolean = typeof setting.value === "boolean";
  const numeric = typeof setting.value === "number";
  const baseline = savedAs && savedAs.server === setting.value ? savedAs.value : server;
  const dirty = !boolean && !locked && value !== baseline;

  async function save(next: unknown) {
    const answer = await confirm({
      title: `Change "${label}"?`,
      body: `${formatValue(setting.key, setting.value)} → ${formatValue(setting.key, next)}. This applies to everyone the next time the rule runs, and is recorded in the audit log.`,
      confirmLabel: "Change it",
    });
    if (!answer.ok) return;
    update.mutate(
      { key: setting.key, value: next },
      {
        onSuccess: () => {
          setSavedAs({ server: setting.value, value: String(next) });
          setValue(String(next));
          setShowSaved(true);
          window.setTimeout(() => setShowSaved(false), SAVED_MS);
        },
      },
    );
  }

  function reset() {
    setValue(baseline);
    setLocalError(null);
    update.reset();
  }

  let control;
  if (locked) {
    control = (
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <span className="font-bold tabular-nums">{String(setting.value)}</span>
        <Badge className="gap-1.5 border border-line">
          <Lock aria-hidden="true" className="size-3.5" />
          Locked · {locked}
        </Badge>
      </div>
    );
  } else if (boolean) {
    const on = setting.value === true;
    control = (
      <div className="flex items-center gap-3 md:justify-end">
        <span aria-hidden="true" className="text-sm font-bold text-muted">
          {on ? "On" : "Off"}
        </span>
        <Switch
          aria-labelledby={labelId}
          checked={on}
          disabled={update.isPending}
          onCheckedChange={(next) => void save(next)}
        />
      </div>
    );
  } else {
    const unit = unitOf(setting.key);
    control = (
      <form
        className="flex flex-wrap items-center gap-2 md:justify-end"
        onSubmit={(event) => {
          event.preventDefault();
          let next: unknown = value;
          if (numeric) {
            next = Number(value);
            if (value.trim() === "" || Number.isNaN(next)) {
              setLocalError("Enter a number.");
              return;
            }
          }
          setLocalError(null);
          void save(next);
        }}
      >
        <UnitInput
          aria-labelledby={labelId}
          aria-invalid={Boolean(localError) || update.isError || undefined}
          type={numeric ? "number" : "text"}
          inputMode={numeric ? "decimal" : undefined}
          step={numeric ? "any" : undefined}
          prefix={unit.prefix}
          suffix={unit.suffix}
          boxClassName={numeric ? "w-36" : "w-full sm:w-72"}
          className={numeric ? "text-right" : undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setLocalError(null);
            setShowSaved(false);
            update.reset();
          }}
        />
        {dirty && (
          <Button variant="ghost" size="sm" className="px-2" aria-label={`Undo change to ${label}`} onClick={reset}>
            <RotateCcw aria-hidden="true" className="size-4" />
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!dirty || update.isPending}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
      </form>
    );
  }

  const problem = localError ?? (update.isError ? errorMessage(update.error, "The value was not saved.") : null);

  return (
    <li
      id={`setting-${setting.key}`}
      data-setting={setting.key}
      className={cn(
        "grid scroll-mt-24 gap-3 px-5 py-4 transition-colors md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-6 xl:px-6",
        dirty && "bg-warning-soft/60",
        problem && "bg-danger-soft/40",
      )}
    >
      <div className="grid min-w-0 gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <span id={labelId} className="font-bold">
            {label}
          </span>
          {dirty && (
            <Badge tone="warning" className="px-2 text-xs">
              Unsaved
            </Badge>
          )}
          {showSaved && !dirty && (
            <span role="status" className="inline-flex items-center gap-1 text-sm font-bold text-brand">
              <Check aria-hidden="true" className="size-4" />
              Saved
            </span>
          )}
        </p>
        {setting.description && <p className="max-w-prose text-sm text-muted">{setting.description}</p>}
        <p className="flex flex-wrap gap-x-3 text-xs text-muted">
          <code className="font-mono">{setting.key}</code>
          {setting.updated_by !== null && <span>Changed {changedOn(setting.updated_at)}</span>}
        </p>
      </div>
      <div className="grid gap-1.5 md:justify-items-end">
        {control}
        {problem && (
          <p role="alert" className="text-sm text-danger md:max-w-72 md:text-right">
            {problem}
          </p>
        )}
      </div>
    </li>
  );
}

/** "/" anywhere on the page (outside a text box) jumps to the search box. */
function useSlashToFocus(target: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const active = event.target as HTMLElement | null;
      if (active && (active.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName))) return;
      event.preventDefault();
      target.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [target]);
}

/** UI3-2: the command menu links to /admin/settings#setting-<key>; once the
 * rows exist, bring that row into view. */
function useScrollToHashedRow(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const show = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id.startsWith("setting-")) document.getElementById(id)?.scrollIntoView?.({ block: "center" });
    };
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, [ready]);
}

export function SettingsScreen() {
  const settings = useSettings();
  useScrollToHashedRow(Boolean(settings.data));
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<GroupId | "all">("all");
  const searchRef = useRef<HTMLInputElement>(null);
  useSlashToFocus(searchRef);

  const rows = useMemo<Row[]>(
    () => (settings.data ?? []).map((setting) => ({ setting, ...describeKey(setting.key) })),
    [settings.data],
  );

  const matching = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return rows;
    return rows.filter((row) =>
      [row.label, row.setting.key, row.setting.description ?? ""].some((text) => text.toLowerCase().includes(wanted)),
    );
  }, [rows, query]);

  const [now] = useState(() => Date.now());

  if (settings.isPending) return <LoadingState label="Loading settings…" />;
  if (settings.isError) {
    return <ErrorState message="Settings could not be loaded." onRetry={() => void settings.refetch()} />;
  }

  const groups = GROUPS.map((item) => ({ ...item, rows: matching.filter((row) => row.group === item.id) })).filter(
    (item) => item.rows.length > 0,
  );
  const shown = group === "all" ? groups : groups.filter((item) => item.id === group);
  const changed = rows.filter((row) => changedThisWeek(row.setting, now)).length;
  const chips = [
    { id: "all" as const, label: "All", count: matching.length },
    ...groups.map((item) => ({ id: item.id, label: item.label, count: item.rows.length })),
  ];

  return (
    <section aria-labelledby="settings-heading" className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid max-w-2xl gap-1">
          <h1 id="settings-heading" className="text-3xl font-bold tracking-tight">
            Settings
          </h1>
          <p className="text-muted">
            Every amount, limit and timer Openow runs on. A change applies the next time its rule runs and is
            recorded in the audit log.
          </p>
          <p className="text-sm text-muted">
            <span>{rows.length} settings</span>
            {changed > 0 && <span> · {changed} changed this week</span>}
          </p>
        </div>
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Find a setting</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <Input
            ref={searchRef}
            type="search"
            placeholder="Find a setting"
            className="pr-10 pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-line px-1.5 text-xs font-bold text-muted"
          >
            /
          </kbd>
        </label>
      </header>

      <div
        role="group"
        aria-label="Setting groups"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
      >
        {chips.map((chip) => {
          const active = group === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setGroup(chip.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors",
                active
                  ? "border-brand bg-brand text-surface"
                  : "border-line bg-surface text-ink hover:border-field hover:bg-canvas",
              )}
            >
              {chip.label}
              <span className={cn("tabular-nums", active ? "text-brand-soft" : "text-muted")}>{chip.count}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <div
          role="status"
          className="grid justify-items-center gap-3 rounded-card border border-line bg-surface px-5 py-10 text-center"
        >
          <span className="grid size-11 place-items-center rounded-full bg-canvas text-muted">
            <Search aria-hidden="true" className="size-5" />
          </span>
          <p className="font-bold">No setting matches “{query.trim()}”.</p>
          <p className="text-sm text-muted">Try a word from the description, like “minutes” or “cash”.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setQuery("");
              setGroup("all");
            }}
          >
            <X aria-hidden="true" className="size-4" />
            Clear search
          </Button>
        </div>
      ) : (
        shown.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.id}
              aria-labelledby={`settings-group-${item.id}`}
              className="overflow-hidden rounded-card border border-line bg-surface"
            >
              <header className="flex items-center gap-3 border-b border-line px-5 py-4 xl:px-6">
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 id={`settings-group-${item.id}`} className="text-lg font-bold">
                    {item.label}
                  </h2>
                  <p className="text-sm text-muted">{item.summary}</p>
                </div>
                <span className="ml-auto shrink-0 text-sm text-muted tabular-nums">
                  {item.rows.length} {item.rows.length === 1 ? "setting" : "settings"}
                </span>
              </header>
              <ul className="divide-y divide-line">
                {item.rows.map((row) => (
                  <SettingRow key={row.setting.key} row={row} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </section>
  );
}
