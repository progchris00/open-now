"use client";

/**
 * UI4-10 Settings (the audit log moved to /admin/audit in UI7-3).
 * Settings: grouped by topic, searchable, each with its description; a
 * change confirms before → after, and money settings ask to type CHANGE.
 * The server checks the bounds and its message is shown. Audit: every
 * recorded change, searchable, opening in a drawer with before → after.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { type Setting, useSettings, useUpdateSetting } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { describeKey, formatValue, GROUPS, LOCKED, unitOf } from "@/features/admin/settings/catalog";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Input } from "../ui/field";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { DashboardChoices } from "./DashboardChoices";
import { SearchChoices } from "./SearchChoices";

export { changedKeys } from "../audit/AuditDesk";

/** Value → text in the box; lists of numbers become "7, 3, 1". */
export function toText(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  return value === null || value === undefined ? "" : String(value);
}

/** Text → the value to send, shaped like the current one; or a problem. */
export function parseValue(text: string, current: unknown): { value?: unknown; problem?: string } {
  if (typeof current === "number") {
    const value = Number(text);
    return text.trim() === "" || Number.isNaN(value) ? { problem: "Enter a number." } : { value };
  }
  if (Array.isArray(current)) {
    const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
    const numbers = parts.map(Number);
    return numbers.some(Number.isNaN) ? { problem: "Numbers separated by commas, like 7, 3, 1." } : { value: numbers };
  }
  return { value: text };
}

/** Changes to money settings (fees, caps in pesos) ask for a typed word. */
export const isDangerous = (key: string) => describeKey(key).group === "money" || unitOf(key).prefix === "₱";

function SettingRow({ setting }: { setting: Setting }) {
  const update = useUpdateSetting();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const { label } = describeKey(setting.key);
  const [text, setText] = useState(toText(setting.value));
  const [problem, setProblem] = useState<string | null>(null);
  const locked = LOCKED[setting.key];
  const unit = unitOf(setting.key);
  const dirty = text !== toText(setting.value);

  const save = async (next: unknown) => {
    const answer = await confirm({
      title: `Change “${label}”?`,
      confirmLabel: "Change setting",
      change: { before: formatValue(setting.key, setting.value), after: formatValue(setting.key, next) },
      body: "It applies to everyone the next time the rule runs.",
      typeToConfirm: isDangerous(setting.key) ? "CHANGE" : undefined,
      danger: isDangerous(setting.key),
    });
    if (!answer.ok) return;
    update.mutate({ key: setting.key, value: next }, { onSuccess: () => toast(`${label} changed`) });
  };

  return (
    <li id={`setting-${setting.key}`} className="grid gap-2 border-b border-ad-line py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-6">
      <div className="grid gap-0.5">
        <span className="font-semibold">{label}</span>
        {setting.description && <span className="text-sm text-ad-muted">{setting.description}</span>}
      </div>
      {locked ? (
        <span className="flex items-center gap-2">
          <span className="ad-num font-semibold">{formatValue(setting.key, setting.value)}</span>
          <Badge>Locked: {locked}</Badge>
        </span>
      ) : typeof setting.value === "boolean" ? (
        <label className="flex min-h-10 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            role="switch"
            aria-checked={setting.value}
            className="size-5 accent-ad-green"
            checked={setting.value}
            disabled={update.isPending}
            onChange={(e) => void save(e.target.checked)}
          />
          <span className="sr-only">{label}</span>
          {setting.value ? "On" : "Off"}
        </label>
      ) : (
        <form
          className="grid gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = parseValue(text, setting.value);
            setProblem(parsed.problem ?? null);
            if (!parsed.problem) void save(parsed.value);
          }}
        >
          <span className="flex items-center gap-2">
            {unit.prefix && <span className="text-ad-muted">{unit.prefix}</span>}
            <Input
              aria-label={label}
              aria-invalid={Boolean(problem) || update.isError || undefined}
              className={typeof setting.value === "number" ? "w-32" : "w-64"}
              inputMode={typeof setting.value === "number" ? "decimal" : undefined}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {unit.suffix && <span className="text-ad-muted">{unit.suffix}</span>}
            {dirty && (
              <>
                <Button type="submit" size="sm" disabled={update.isPending}>
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    setText(toText(setting.value));
                    setProblem(null);
                    update.reset();
                  }}
                >
                  Undo
                </Button>
              </>
            )}
          </span>
          {(problem || update.isError) && (
            <span role="alert" className="text-sm text-ad-red">
              {problem ?? errorMessage(update.error, "The setting could not be saved.")}
            </span>
          )}
        </form>
      )}
    </li>
  );
}

function SettingsList() {
  const settings = useSettings();
  const [query, setQuery] = useState("");
  if (settings.isPending) return <Skeleton label="Loading settings" lines={8} />;
  if (settings.isError) return <ErrorState message="Settings could not be loaded." onRetry={() => void settings.refetch()} />;
  const wanted = query.trim().toLowerCase();
  const shown = settings.data.filter((s) =>
    !wanted || `${s.key} ${describeKey(s.key).label} ${s.description}`.toLowerCase().includes(wanted),
  );
  const groups = GROUPS.map((group) => ({ group, rows: shown.filter((s) => describeKey(s.key).group === group.id) })).filter((g) => g.rows.length > 0);
  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Setting topics" className="hidden content-start gap-1 lg:sticky lg:top-20 lg:grid">
        {groups.map(({ group, rows }) => (
          <a key={group.id} href={`#group-${group.id}`} className="flex justify-between rounded-lg px-2 py-1.5 hover:bg-ad-raised">
            {group.label}
            <span className="ad-num text-ad-muted">{rows.length}</span>
          </a>
        ))}
      </nav>
      <div className="grid content-start gap-6">
        <div className="max-w-sm">
          <label htmlFor="setting-search" className="sr-only">
            Search settings
          </label>
          <Input id="setting-search" type="search" placeholder="Search settings" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {groups.length === 0 && <EmptyState title={`No setting matches “${query}”.`} />}
        {groups.map(({ group, rows }) => (
          <section key={group.id} id={`group-${group.id}`} aria-labelledby={`h-${group.id}`} className="scroll-mt-20 rounded-xl border border-ad-line bg-ad-surface px-4">
            <h2 id={`h-${group.id}`} className="pt-4 text-[19px] font-bold">
              {group.label}
            </h2>
            <p className="text-sm text-ad-muted">{group.summary}</p>
            <ul>
              {rows.map((s) => (
                <SettingRow key={`${s.key}-${toText(s.value)}`} setting={s} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}


export function SettingsDesk() {
  const router = useRouter();
  const params = useSearchParams();
  const oldAuditLink = params.get("tab") === "audit";
  // UI7-3: the audit log has its own page; old links still land on it.
  useEffect(() => {
    if (!oldAuditLink) return;
    const open = params.get("open");
    router.replace(open ? `/admin/audit?open=${open}` : "/admin/audit");
  }, [oldAuditLink, params, router]);
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Settings"
        description={
          <>
            The rules Openow runs on. Every change is recorded in the{" "}
            <Link href="/admin/audit" className="font-semibold text-ad-green hover:underline">
              audit log
            </Link>
            .
          </>
        }
      />
      <DashboardChoices />
      <SearchChoices />
      <SettingsList />
    </div>
  );
}
