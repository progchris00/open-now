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
import { useEffect, useMemo, useState } from "react";

import { type Setting, useSettingGroups, useSettings, useUpdateSetting } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { describeKey, formatValue, GROUPS, LOCKED, unitOf } from "@/features/admin/settings/catalog";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Input } from "../ui/field";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { PERSONAL_SECTIONS, PersonalPane, resolveSection } from "./sections";
import { type PlatformGroup, ScopeLine, SectionPicker, SettingsNav, SettingsSearch } from "./SettingsLayout";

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

const NUMBER_KINDS = new Set(["number", "money", "percent", "minutes", "hours", "days", "seconds", "months", "km", "mb", "multiplier"]);

/** UI14-1: how to show a setting, from the server's registry; the catalog fills in for older servers. */
export function metaOf(setting: Setting) {
  const fallback = describeKey(setting.key);
  const unit = unitOf(setting.key);
  const has = (v: unknown) => v !== undefined && v !== null && v !== "";
  return {
    label: setting.label || fallback.label,
    group: setting.group || fallback.group,
    subgroup: setting.subgroup ?? "",
    kind: setting.kind || (typeof setting.value === "boolean" ? "switch" : Array.isArray(setting.value) ? "number_list" : typeof setting.value === "number" ? "number" : "text"),
    prefix: has(setting.prefix) || has(setting.kind) ? setting.prefix ?? "" : unit.prefix ?? "",
    suffix: has(setting.suffix) || has(setting.kind) ? setting.suffix ?? "" : unit.suffix ?? "",
    min: setting.min ?? null,
    max: setting.max ?? null,
    step: setting.step ?? null,
    danger: setting.danger ?? isDangerous(setting.key),
    locked: setting.locked || LOCKED[setting.key] || "",
  };
}

/** A problem with the typed value, shown before saving (the server checks again). */
export function liveProblem(text: string, meta: ReturnType<typeof metaOf>): string | null {
  if (meta.kind === "url") return text && !/^https?:\/\//.test(text.trim()) ? "Enter a link starting with https://" : null;
  if (!NUMBER_KINDS.has(meta.kind) || text.trim() === "") return null;
  const value = Number(text);
  if (Number.isNaN(value)) return "Enter a number.";
  const unit = meta.suffix ? ` ${meta.suffix}` : "";
  const money = (n: number) => `${meta.prefix}${n.toLocaleString("en-PH")}`;
  if (meta.step === 1 && !Number.isInteger(value)) return "A whole number.";
  if (meta.min !== null && meta.max !== null && (value < meta.min || value > meta.max)) return `Between ${money(meta.min)} and ${money(meta.max)}${unit}.`;
  if (meta.min !== null && value < meta.min) return `At least ${money(meta.min)}${unit}.`;
  if (meta.max !== null && value > meta.max) return `At most ${money(meta.max)}${unit}.`;
  return null;
}

function SettingRow({ setting }: { setting: Setting }) {
  const update = useUpdateSetting();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const meta = metaOf(setting);
  const { label } = meta;
  const [text, setText] = useState(toText(setting.value));
  const [problem, setProblem] = useState<string | null>(null);
  const locked = meta.locked;
  const unit = { prefix: meta.prefix, suffix: meta.suffix };
  const dirty = text !== toText(setting.value);
  const live = dirty ? liveProblem(text, meta) : null;
  const numeric = NUMBER_KINDS.has(meta.kind);

  const save = async (next: unknown) => {
    const answer = await confirm({
      title: `Change “${label}”?`,
      confirmLabel: "Change setting",
      change: { before: formatValue(setting.key, setting.value), after: formatValue(setting.key, next) },
      body: "It applies to everyone the next time the rule runs.",
      typeToConfirm: meta.danger ? "CHANGE" : undefined,
      danger: meta.danger,
    });
    if (!answer.ok) return;
    update.mutate({ key: setting.key, value: next }, { onSuccess: () => toast(`${label} changed`) });
  };

  return (
    <li id={setting.key} className="grid scroll-mt-24 gap-2 rounded-lg border-b target:bg-ad-green-soft/40 border-ad-line py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-6">
      <div className="grid gap-0.5">
        <span className="font-semibold">{label}</span>
        {setting.description && <span className="text-sm text-ad-muted">{setting.description}</span>}
      </div>
      {locked ? (
        <span className="flex items-center gap-2">
          <span className="ad-num font-semibold">{formatValue(setting.key, setting.value)}</span>
          <Badge>Locked: {locked}</Badge>
        </span>
      ) : meta.kind === "switch" || typeof setting.value === "boolean" ? (
        <label className="flex min-h-10 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            role="switch"
            aria-checked={setting.value === true}
            className="size-5 accent-ad-green"
            checked={setting.value === true}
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
              aria-invalid={Boolean(problem || live) || update.isError || undefined}
              type={numeric ? "number" : meta.kind === "url" ? "url" : "text"}
              min={numeric && meta.min !== null ? meta.min : undefined}
              max={numeric && meta.max !== null ? meta.max : undefined}
              step={numeric ? (meta.step ?? "any") : undefined}
              className={numeric ? "w-32" : "w-64"}
              inputMode={numeric ? "decimal" : undefined}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {unit.suffix && <span className="text-ad-muted">{unit.suffix}</span>}
            {dirty && (
              <>
                <Button type="submit" size="sm" disabled={update.isPending || Boolean(live)}>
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
          {(live || problem || update.isError) && (
            <span role="alert" className="text-sm text-ad-red">
              {live ?? problem ?? errorMessage(update.error, "The setting could not be saved.")}
            </span>
          )}
        </form>
      )}
    </li>
  );
}

type Section = { id: string; label: string; summary: string };

function GroupPanel({ section, rows }: { section: Section; rows: Setting[] }) {
  return (
    <section aria-labelledby={`h-${section.id}`} className="rounded-xl border border-ad-line bg-ad-surface px-4">
      <h2 id={`h-${section.id}`} className="pt-4 text-[19px] font-bold">
        {section.label}
      </h2>
      <p className="text-sm text-ad-muted">{section.summary}</p>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to set here yet." />
      ) : (
        // UI14-1: long groups split under the registry's sub-headings.
        [...new Set(rows.map((s) => metaOf(s).subgroup))].map((sub) => (
          <div key={sub || "all"}>
            {sub && <h3 className="pt-4 text-sm font-semibold uppercase tracking-wide text-ad-muted">{sub}</h3>}
            <ul>
              {rows
                .filter((s) => metaOf(s).subgroup === sub)
                .map((s) => (
                  <SettingRow key={`${s.key}-${toText(s.value)}`} setting={s} />
                ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function Panes() {
  const params = useSearchParams();
  const settings = useSettings();
  const groupsQuery = useSettingGroups();
  const { section: chosen, tab } = resolveSection(params.get("section"), params.get("tab"));
  const list = useMemo(() => settings.data ?? [], [settings.data]);
  // The server's groups; the catalog's until they load (or if they fail).
  const groups: PlatformGroup[] = useMemo(
    () => groupsQuery.data ?? GROUPS.map((g) => ({ id: g.id, label: g.label, summary: g.summary, icon: "" })),
    [groupsQuery.data],
  );
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const s of list) out[metaOf(s).group] = (out[metaOf(s).group] ?? 0) + 1;
    return out;
  }, [list]);
  const known = PERSONAL_SECTIONS.some((x) => x.id === chosen) || groups.some((g) => g.id === chosen);
  const active = chosen && known ? chosen : "dashboard";
  const personal = PERSONAL_SECTIONS.find((x) => x.id === active);
  const group = groups.find((g) => g.id === active);
  return (
    <div className="grid gap-5">
      <SettingsSearch settings={list} groups={groups} labelOf={metaOf} />
      <SectionPicker active={active} groups={groups} counts={counts} />
      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <SettingsNav active={active} tab={tab} groups={groups} counts={counts} />
        <div className="grid min-w-0 content-start gap-3">
          <ScopeLine scope={personal ? "you" : "everyone"} where={personal ? "Your console" : "Platform rules"} />
          {personal ? (
            <PersonalPane section={personal} tab={tab} />
          ) : settings.isPending ? (
            <Skeleton label="Loading settings" lines={8} />
          ) : settings.isError ? (
            <ErrorState message="Settings could not be loaded." onRetry={() => void settings.refetch()} />
          ) : (
            <GroupPanel section={{ id: active, label: group?.label ?? "Other", summary: group?.summary ?? "" }} rows={list.filter((s) => metaOf(s).group === active)} />
          )}
        </div>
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
            How Openow runs, and how your console looks. Every change is recorded in the{" "}
            <Link href="/admin/audit" className="font-semibold text-ad-green hover:underline">
              audit log
            </Link>
            .
          </>
        }
      />
      <Panes />
    </div>
  );
}
