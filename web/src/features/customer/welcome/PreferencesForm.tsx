"use client";

/**
 * C6: the welcome survey questions, also used in Account → Preferences.
 * Only codes, no free text and nothing sensitive (RA 10173). On a phone it
 * is 3 small steps; on a desktop one screen.
 */
import { useState } from "react";

import type { PreferenceAnswers, Preferences } from "@/api/catalog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const ORDER_FOR = [
  ["me", "Just me"],
  ["family", "Family"],
  ["group", "Office or group"],
] as const;
const TIMES = [
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["merienda", "Merienda"],
  ["dinner", "Dinner"],
  ["late_night", "Late night"],
] as const;
const BUDGET = [
  ["under_200", "Under ₱200"],
  ["200_500", "₱200–500"],
  ["over_500", "Over ₱500"],
] as const;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm font-bold",
        on ? "border-brand bg-brand text-surface" : "border-line bg-surface text-ink",
      )}
    >
      {children}
    </button>
  );
}

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

export function PreferencesForm({
  state,
  onSave,
  saving,
  submitLabel = "Save",
  extra,
}: {
  state: Preferences;
  onSave: (answers: PreferenceAnswers) => void;
  saving?: boolean;
  submitLabel?: string;
  extra?: React.ReactNode;
}) {
  const [answers, setAnswers] = useState<PreferenceAnswers>({
    categories: state.categories ?? [],
    order_for: state.order_for ?? "",
    times: state.times ?? [],
    budget: state.budget ?? "",
  });
  const [step, setStep] = useState(0);
  const steps = [
    <fieldset key="what" className="grid gap-2">
      <legend className="mb-1 font-bold">What do you order most?</legend>
      <div className="flex flex-wrap gap-2">
        {state.options.categories.map((option) => (
          <Chip
            key={option.slug}
            on={(answers.categories ?? []).includes(option.slug)}
            onClick={() => setAnswers({ ...answers, categories: toggle(answers.categories ?? [], option.slug) })}
          >
            {option.name}
          </Chip>
        ))}
      </div>
    </fieldset>,
    <div key="who" className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-bold">Who do you usually order for?</legend>
        <div className="flex flex-wrap gap-2">
          {ORDER_FOR.map(([value, label]) => (
            <Chip
              key={value}
              on={answers.order_for === value}
              onClick={() => setAnswers({ ...answers, order_for: answers.order_for === value ? "" : value })}
            >
              {label}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-bold">When do you usually order?</legend>
        <div className="flex flex-wrap gap-2">
          {TIMES.map(([value, label]) => (
            <Chip
              key={value}
              on={(answers.times ?? []).includes(value)}
              onClick={() => setAnswers({ ...answers, times: toggle(answers.times ?? [], value) })}
            >
              {label}
            </Chip>
          ))}
        </div>
      </fieldset>
    </div>,
    <fieldset key="budget" className="grid gap-2">
      <legend className="mb-1 font-bold">Usual budget per order? (optional)</legend>
      <div className="flex flex-wrap gap-2">
        {BUDGET.map(([value, label]) => (
          <Chip
            key={value}
            on={answers.budget === value}
            onClick={() => setAnswers({ ...answers, budget: answers.budget === value ? "" : value })}
          >
            {label}
          </Chip>
        ))}
      </div>
    </fieldset>,
  ];
  const last = step === steps.length - 1;

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(answers);
      }}
    >
      {steps.map((content, index) => (
        <div key={index} className={cn(index === step ? "grid" : "hidden md:grid")}>
          {content}
        </div>
      ))}
      <p className="text-sm text-muted md:hidden">
        Step {step + 1} of {steps.length}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {!last && (
          <Button className="md:hidden" onClick={() => setStep(step + 1)}>
            Next
          </Button>
        )}
        <Button type="submit" className={cn(!last && "hidden md:inline-flex")} disabled={saving}>
          {submitLabel}
        </Button>
        {extra}
      </div>
    </form>
  );
}
