"use client";

/**
 * C6: a short welcome survey after the first sign-in, before the home.
 * "Skip for now" is always there; a skipped survey comes back at most
 * survey_max_prompts times. Every shop is listed either way.
 */
import { useMe } from "@/api/auth";
import { usePreferences, useSavePreferences, useSkipPreferences } from "@/api/catalog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { PreferencesForm } from "./PreferencesForm";

export function useSurveyDue(): boolean {
  const me = useMe();
  const prefs = usePreferences(Boolean(me.data));
  return Boolean(me.data && prefs.data?.ask);
}

export function WelcomeSurvey() {
  const prefs = usePreferences(true);
  const save = useSavePreferences();
  const skip = useSkipPreferences();
  if (!prefs.data) return null;
  return (
    <Card className="mx-auto grid w-full max-w-2xl gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Welcome to Openow</h1>
          <p className="text-muted">A few taps so we can show shops you&apos;ll like first.</p>
        </div>
        <Button variant="ghost" disabled={skip.isPending} onClick={() => skip.mutate()}>
          Skip for now
        </Button>
      </div>
      <PreferencesForm
        state={prefs.data}
        saving={save.isPending}
        submitLabel="Show my shops"
        onSave={(answers) => save.mutate(answers)}
      />
    </Card>
  );
}
