"use client";

/**
 * A9 Settings (S4-10.1): every amount, limit and timer is a setting an admin
 * can change without code. Cash-only payment is shown but locked. The server
 * checks each value; its rule shows on the row.
 */
import { useConfirm } from "@/components/ui/confirm";
import { useState } from "react";

import { type Setting, useSettings, useUpdateSetting } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";

const LOCKED = new Set(["payment_method"]);

function parse(raw: string, current: unknown): unknown {
  if (typeof current === "number") return Number(raw);
  return raw;
}

function SettingRow({ setting }: { setting: Setting }) {
  const update = useUpdateSetting();
  const confirm = useConfirm();
  const [value, setValue] = useState(String(setting.value ?? ""));
  const locked = LOCKED.has(setting.key);
  return (
    <tr className="border-t border-line align-top">
      <td className="p-3">
        <span className="block font-mono text-sm">{setting.key}</span>
        {setting.description && (
          <span className="mt-1 block max-w-md text-sm text-muted">{setting.description}</span>
        )}
      </td>
      <td className="p-3">
        {locked ? (
          <span className="text-muted">
            {String(setting.value)} · Locked: cash on delivery only
          </span>
        ) : (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const next = parse(value, setting.value);
              const answer = await confirm({
                title: `Change ${setting.key}?`,
                body: `${String(setting.value)} → ${String(next)}. This applies to everyone from the next check.`,
                confirmLabel: "Change it",
              });
              if (answer.ok) update.mutate({ key: setting.key, value: next });
            }}
          >
            <Input
              aria-label={`Value of ${setting.key}`}
              className="max-w-48"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <Button type="submit" size="sm" disabled={update.isPending}>
              Save
            </Button>
            {update.isSuccess && <span className="text-sm text-brand">Saved</span>}
            {update.isError && (
              <span role="alert" className="w-full text-sm text-danger">
                {errorMessage(update.error, "The value was not saved.")}
              </span>
            )}
          </form>
        )}
      </td>
    </tr>
  );
}

export function SettingsScreen() {
  const settings = useSettings();
  if (settings.isPending) return <LoadingState />;
  if (settings.isError) {
    return <ErrorState message="Settings could not be loaded." onRetry={() => void settings.refetch()} />;
  }
  return (
    <section aria-labelledby="settings-heading" className="grid gap-4">
      <h1 id="settings-heading" className="text-2xl font-bold">
        Settings
      </h1>
      <p className="text-muted">
        Every amount, limit and timer. Changes apply the next time a rule runs and are
        recorded in the audit log.
      </p>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full text-left">
          <thead className="bg-canvas text-sm">
            <tr>
              <th className="p-3">Setting</th>
              <th className="p-3">Value</th>
            </tr>
          </thead>
          <tbody>
            {settings.data.map((setting) => (
              <SettingRow key={setting.key} setting={setting} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
