"use client";

/**
 * UI4-10 Settings and the audit log, as two tabs (?tab=audit).
 * Settings: grouped by topic, searchable, each with its description; a
 * change confirms before → after, and money settings ask to type CHANGE.
 * The server checks the bounds and its message is shown. Audit: every
 * recorded change, searchable, opening in a drawer with before → after.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AuditEntry, type Setting, useAudit, useSettings, useUpdateSetting } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { auditAction, describeKey, formatValue, GROUPS, LOCKED, unitOf } from "@/features/admin/settings/catalog";

import { useOpenParam } from "../shell/useOpen";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Input } from "../ui/field";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { Tabs } from "../ui/tabs";
import { useToast } from "../ui/toast";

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

const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

/** The keys that differ between before and after, for the drawer. */
export function changedKeys(before: unknown, after: unknown): { key: string; before: unknown; after: unknown }[] {
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObject(before) || !isObject(after)) return [{ key: "value", before, after }];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }));
}

const show = (value: unknown) => (value === undefined || value === null || value === "" ? "empty" : typeof value === "object" ? JSON.stringify(value) : String(value));

function AuditLog() {
  const audit = useAudit("");
  const [open, setOpen] = useOpenParam();
  const id = Number(open?.match(/^audit-(\d+)$/)?.[1]) || null;
  if (audit.isPending) return <Skeleton label="Loading the audit log" lines={8} />;
  if (audit.isError) return <ErrorState message="The audit log could not be loaded." onRetry={() => void audit.refetch()} />;
  const entry = audit.data.find((row) => row.id === id);
  const columns: Column<AuditEntry>[] = [
    { key: "what", header: "What", cell: (r) => auditAction(r.what), sortBy: (r) => r.what },
    { key: "target", header: "On", cell: (r) => (r.what === "setting.value" ? describeKey(r.target_id).label : `${r.target_type} #${r.target_id}`) },
    { key: "who", header: "Who", cell: (r) => r.who_label || "System", sortBy: (r) => r.who_label },
    { key: "when", header: "When", cell: (r) => when(r.when), sortBy: (r) => r.when },
  ];
  return (
    <>
      <Table
        caption="Audit log"
        rows={audit.data}
        columns={columns}
        rowKey={(r) => r.id}
        rowLabel={(r) => `${auditAction(r.what)} by ${r.who_label || "System"}`}
        onOpen={(r) => setOpen(`audit-${r.id}`)}
        openKey={id}
        searchText={(r) => `${r.what} ${r.target_type} ${r.target_id} ${r.who_label} ${describeKey(r.target_id).label}`}
        empty="Nothing recorded yet."
      />
      {entry && (
        <Drawer title={auditAction(entry.what)} onClose={() => setOpen(null)}>
          <div className="grid gap-4">
            <p className="text-ad-muted">
              {entry.who_label || "System"}, {when(entry.when)}. {entry.target_type} #{entry.target_id}.
            </p>
            <table className="w-full">
              <caption className="sr-only">What changed</caption>
              <thead className="text-left text-sm text-ad-muted">
                <tr>
                  <th scope="col" className="py-1 pr-2">Field</th>
                  <th scope="col" className="py-1 pr-2">Before</th>
                  <th scope="col" className="py-1">After</th>
                </tr>
              </thead>
              <tbody>
                {changedKeys(entry.before, entry.after).map((row) => (
                  <tr key={row.key} className="border-t border-ad-line align-top">
                    <th scope="row" className="py-1.5 pr-2 text-left font-medium">{row.key}</th>
                    <td className="py-1.5 pr-2 break-all text-ad-red">
                      {entry.what === "setting.value" ? formatValue(entry.target_id, row.before) : show(row.before)}
                    </td>
                    <td className="py-1.5 break-all text-ad-green">
                      {entry.what === "setting.value" ? formatValue(entry.target_id, row.after) : show(row.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Drawer>
      )}
    </>
  );
}

export function SettingsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab") === "audit" ? "audit" : "settings";
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-[30px] leading-tight font-bold">Settings</h1>
        <p className="text-ad-muted">The rules Openow runs on. Every change is recorded in the audit log.</p>
      </header>
      <Tabs
        label="Settings"
        value={tab}
        onChange={(next) => router.replace(`${pathname}?tab=${next}`, { scroll: false })}
        tabs={[
          { value: "settings", label: "Settings" },
          { value: "audit", label: "Audit log" },
        ]}
      />
      {tab === "settings" ? <SettingsList /> : <AuditLog />}
    </div>
  );
}
