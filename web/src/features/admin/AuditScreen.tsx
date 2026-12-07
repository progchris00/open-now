"use client";

/**
 * A9 Audit log (S4-10.1, UI3-1): who changed what, with before and after,
 * shown as "Recent changes" beside the settings. Setting changes read in the
 * Settings page's own labels and units; other entries keep their raw values.
 */
import { History, Search } from "lucide-react";
import { useState } from "react";

import { type AuditEntry, useAudit } from "@/api/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";

import { describeKey, formatValue } from "./settings/catalog";

const SETTING_CHANGED = "setting.value";

function short(value: unknown): string {
  return value === null || value === undefined ? "" : JSON.stringify(value);
}

/** "order.accepted" → "Order accepted". */
function action(what: string): string {
  if (what === SETTING_CHANGED) return "Setting changed";
  const words = what.replaceAll(/[._]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Entry({ entry }: { entry: AuditEntry }) {
  const isSetting = entry.what === SETTING_CHANGED;
  const hasChange = entry.before !== null || entry.after !== null;
  return (
    <li className="grid gap-1.5 px-4 py-3 text-sm">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="font-bold">{action(entry.what)}</span>
        <time dateTime={entry.when} className="text-xs text-muted tabular-nums">
          {when(entry.when)}
        </time>
      </p>
      <p className="text-muted">
        <code className="font-mono text-xs">{entry.what}</code> ·{" "}
        {isSetting ? describeKey(entry.target_id).label : `${entry.target_type} #${entry.target_id}`} · by{" "}
        <span className="text-ink">{entry.who_label || "system"}</span>
      </p>
      {hasChange &&
        (isSetting ? (
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-canvas px-2 py-0.5 font-bold tabular-nums line-through decoration-muted">
              {formatValue(entry.target_id, entry.before)}
            </span>
            <span className="text-muted">
              <span aria-hidden="true">→</span>
              <span className="sr-only">changed to</span>
            </span>
            <span className="rounded-full bg-brand-soft px-2 py-0.5 font-bold text-brand-strong tabular-nums">
              {formatValue(entry.target_id, entry.after)}
            </span>
          </p>
        ) : (
          <p className="rounded-control bg-canvas px-2.5 py-1.5 font-mono text-xs break-all text-muted">
            {short(entry.before)} → {short(entry.after)}
          </p>
        ))}
    </li>
  );
}

export function AuditScreen() {
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState("");
  const audit = useAudit(target);

  return (
    <section
      aria-labelledby="audit-heading"
      className="grid overflow-hidden rounded-card border border-line bg-surface xl:sticky xl:top-24"
    >
      <header className="grid gap-3 border-b border-line px-4 py-4">
        <div className="flex items-center gap-2">
          <History aria-hidden="true" className="size-5 text-brand" />
          <h2 id="audit-heading" className="text-lg font-bold">
            Recent changes
          </h2>
          {target && (
            <button
              type="button"
              className="ml-auto text-sm font-bold text-brand underline-offset-2 hover:underline"
              onClick={() => {
                setDraft("");
                setTarget("");
              }}
            >
              Show all
            </button>
          )}
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setTarget(draft.trim());
          }}
        >
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-bold">
            Order or record number
            <Input
              value={draft}
              placeholder="e.g. 1042 or accept_minutes"
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <Button type="submit" variant="secondary">
            <Search aria-hidden="true" className="size-4" />
            Filter
          </Button>
        </form>
      </header>
      {/* Scrolls inside the panel; focusable so a keyboard can scroll it too. */}
      <div
        role="region"
        aria-label="Change list"
        tabIndex={0}
        className="max-h-[70vh] overflow-y-auto focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus"
      >
        {audit.isPending && <LoadingState label="Loading changes…" />}
        {audit.isError && <ErrorState message="The audit log could not be loaded." />}
        {audit.data?.length === 0 && (
          <p role="status" className="px-4 py-8 text-center text-sm text-muted">
            No changes{target ? ` for ${target}` : ""} yet.
          </p>
        )}
        <ol className="divide-y divide-line">
          {audit.data?.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ol>
      </div>
    </section>
  );
}
