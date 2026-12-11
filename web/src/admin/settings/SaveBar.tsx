"use client";

/**
 * UI14-3: one save bar for every "Your console" section. It sticks to the
 * bottom of the section while you edit: "Unsaved changes · Reset · Discard ·
 * Save". Save is off until something changed (or while a problem stands).
 */
import { Button } from "../ui/button";

export function SaveBar({
  dirty,
  saving,
  problem,
  onSave,
  onDiscard,
  onReset,
}: {
  dirty: boolean;
  saving: boolean;
  problem?: string | null;
  onSave: () => void;
  onDiscard: () => void;
  onReset?: () => void;
}) {
  return (
    <div
      role="region"
      aria-label="Save changes"
      className="sticky bottom-0 z-20 -mx-4 -mb-4 flex flex-wrap items-center gap-2 rounded-b-xl border-t border-ad-line bg-ad-surface px-4 py-3"
    >
      <span className="text-sm">
        {problem ? (
          <span className="text-ad-amber-ink">{problem}</span>
        ) : dirty ? (
          <span className="inline-flex items-center gap-1.5 text-ad-amber-ink">
            <span aria-hidden="true" className="size-2 rounded-full bg-ad-amber" />
            Unsaved changes
          </span>
        ) : (
          <span className="text-ad-muted">All changes saved</span>
        )}
      </span>
      <span className="ml-auto flex flex-wrap gap-2">
        {onReset && (
          <Button variant="quiet" size="sm" disabled={saving} onClick={onReset}>
            Reset to default
          </Button>
        )}
        <Button variant="secondary" size="sm" disabled={!dirty || saving} onClick={onDiscard}>
          Discard
        </Button>
        <Button size="sm" disabled={!dirty || saving || Boolean(problem)} onClick={onSave}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </span>
    </div>
  );
}
