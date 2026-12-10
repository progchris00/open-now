"use client";

/**
 * UI7-6 Settings → Dashboard: this admin picks the figures on the dashboard
 * (2-6) and in Cash & payments (1-4), and their order. Saved on the server
 * for this admin only, so it follows them to any device.
 */
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import { useDashboardPreference, useSetDashboardPreference } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";

import {
  CASH_OPTIONS,
  type CashKey,
  DEFAULT_CASH,
  DEFAULT_FIGURES,
  FIGURE_OPTIONS,
  type FigureKey,
  LIMITS,
} from "../desk/figures";
import { Button, IconButton } from "../ui/button";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

/** Swap item i with its neighbour (by = -1 up, +1 down); unchanged at the ends. */
export function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

type Option = { key: string; label: string };

function Checklist({
  title,
  hint,
  options,
  chosen,
  setChosen,
  max,
}: {
  title: string;
  hint: string;
  options: readonly Option[];
  chosen: string[];
  setChosen: (next: string[]) => void;
  max: number;
}) {
  const full = chosen.length >= max;
  const ordered = [...chosen.map((key) => options.find((o) => o.key === key)!), ...options.filter((o) => !chosen.includes(o.key))];
  return (
    <fieldset aria-label={title} className="grid content-start gap-2">
      <legend className="mb-1 font-semibold">{title}</legend>
      <p className="text-sm text-ad-muted">{hint}</p>
      <ul className="grid gap-1">
        {ordered.map((option) => {
          const at = chosen.indexOf(option.key);
          const on = at >= 0;
          return (
            <li key={option.key} className={cn("flex min-h-10 items-center gap-2 rounded-lg px-2", on && "bg-ad-raised")}>
              <label className="flex flex-1 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && full}
                  onChange={() => setChosen(on ? chosen.filter((k) => k !== option.key) : [...chosen, option.key])}
                  className="size-4 accent-[var(--ad-green)]"
                />
                <span className={cn(!on && full && "text-ad-muted")}>{option.label}</span>
              </label>
              {on && (
                <span className="flex gap-0.5">
                  <IconButton label={`Move ${option.label} up`} className="size-8 disabled:opacity-40" disabled={at === 0} onClick={() => setChosen(move(chosen, at, -1))}>
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Move ${option.label} down`}
                    className="size-8 disabled:opacity-40"
                    disabled={at === chosen.length - 1}
                    onClick={() => setChosen(move(chosen, at, 1))}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </IconButton>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function Editor({ figures: savedFigures, cash: savedCash }: { figures: string[]; cash: string[] }) {
  const save = useSetDashboardPreference();
  const toast = useToast();
  const [figures, setFigures] = useState(savedFigures);
  const [cash, setCash] = useState(savedCash);
  const [fMin, fMax] = LIMITS.figures;
  const [cMin, cMax] = LIMITS.cash;
  const problem =
    figures.length < fMin ? `Choose at least ${fMin} figures.` : cash.length < cMin ? `Choose at least ${cMin} cash figure.` : null;
  return (
    <section aria-labelledby="dashboard-choices" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div>
        <h2 id="dashboard-choices" className="text-[19px] font-bold">
          Dashboard
        </h2>
        <p className="text-ad-muted">What you see on your dashboard. Only you see this choice.</p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Checklist
          title="Dashboard figures"
          hint={`Choose ${fMin} to ${fMax}, in the order you want them.`}
          options={FIGURE_OPTIONS}
          chosen={figures}
          setChosen={setFigures}
          max={fMax}
        />
        <Checklist
          title="Cash & payments"
          hint={`Choose ${cMin} to ${cMax}.`}
          options={CASH_OPTIONS}
          chosen={cash}
          setChosen={setCash}
          max={cMax}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={Boolean(problem) || save.isPending}
          onClick={() =>
            save.mutate(
              { figures: figures as FigureKey[], cash: cash as CashKey[] } as never,
              {
                onSuccess: () => toast("Dashboard saved."),
                onError: (error) => toast(errorMessage(error, "The dashboard could not be saved.")),
              },
            )
          }
        >
          Save dashboard
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setFigures([...DEFAULT_FIGURES]);
            setCash([...DEFAULT_CASH]);
          }}
        >
          Reset to default
        </Button>
        {problem && (
          <p role="status" className="text-sm text-ad-amber-ink">
            {problem}
          </p>
        )}
      </div>
    </section>
  );
}

export function DashboardChoices() {
  const pref = useDashboardPreference();
  if (pref.isPending) return <Skeleton label="Loading your dashboard choice" lines={4} />;
  if (pref.isError) return <ErrorState message="Your dashboard choice could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor figures={pref.data.figures} cash={pref.data.cash} />;
}
