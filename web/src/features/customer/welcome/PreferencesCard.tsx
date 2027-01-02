"use client";

/** C6: Account → Preferences, the survey answers edited later. */
import { usePreferences, useSavePreferences } from "@/api/catalog";

import { PreferencesForm } from "./PreferencesForm";

export function PreferencesCard() {
  const prefs = usePreferences(true);
  const save = useSavePreferences();
  if (!prefs.data) return null;
  return (
    <section aria-labelledby="preferences-heading" className="grid gap-2">
      <h2 id="preferences-heading" className="text-xl font-bold">
        Preferences
      </h2>
      <p className="text-sm text-muted">Used only to pick shops to show first.</p>
      <PreferencesForm
        state={prefs.data}
        saving={save.isPending}
        onSave={(answers) => save.mutate(answers)}
        extra={save.isSuccess ? <span role="status">Saved.</span> : null}
      />
    </section>
  );
}
