"use client";

/**
 * UI8-5 Build a figure from safe pieces: a measure, optional filters (areas,
 * payment method), a period and a comparison, with a live preview. The cash
 * panel only offers money measures.
 */
import { useState } from "react";

import { type AdminFigure, type FigureSpec, useAdminAreas, useCreateFigure, usePreviewFigure, useUpdateFigure } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { COMPARE_OPTIONS, MEASURE_OPTIONS, PERIOD_OPTIONS } from "../desk/figures";
import { customValue } from "../desk/Stats";
import { Button } from "../ui/button";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { useToast } from "../ui/toast";
import { cn } from "@/lib/cn";

function useDebouncedSpec(spec: FigureSpec | null) {
  // A tiny settle so typing the name doesn't fire a preview per key.
  const [value, setValue] = useState(spec);
  const key = JSON.stringify(spec);
  const [last, setLast] = useState(key);
  if (key !== last) {
    setLast(key);
    setValue(spec);
  }
  return value;
}

/** The fields of a figure as the builder edits them. */
type Draft = {
  name: string;
  measure: string;
  filters: Record<string, unknown>;
  period: string;
  compare: string;
  warn_above: string | null;
  warn_below: string | null;
};

function draftOf(figure: AdminFigure): Draft {
  return {
    name: figure.name,
    measure: figure.measure,
    filters: (figure.filters ?? {}) as Record<string, unknown>,
    period: figure.period,
    compare: figure.compare ?? "none",
    warn_above: figure.warn_above ?? null,
    warn_below: figure.warn_below ?? null,
  };
}

/** UI10-3: only the fields that differ from the saved figure. */
export function changes(before: Draft, after: Draft): Partial<Draft> {
  const out: Partial<Draft> = {};
  for (const key of Object.keys(after) as (keyof Draft)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) (out as Record<string, unknown>)[key] = after[key];
  }
  return out;
}

export function FigureBuilder({ panel, figure, onClose }: { panel: "figures" | "cash"; figure?: AdminFigure; onClose: () => void }) {
  const measures = MEASURE_OPTIONS.filter((m) => (m.panels as readonly string[]).includes(panel));
  const areas = useAdminAreas();
  const create = useCreateFigure();
  const update = useUpdateFigure();
  const toast = useToast();
  const start = figure ? draftOf(figure) : null;
  const [name, setName] = useState(start?.name ?? "");
  const [measure, setMeasure] = useState<string>(start?.measure ?? measures[0].key);
  const [area, setArea] = useState<number[]>((start?.filters.area as number[] | undefined) ?? []);
  const [payment, setPayment] = useState((start?.filters.payment_method as string | undefined) ?? "");
  const [period, setPeriod] = useState(start?.period ?? "today");
  const [compare, setCompare] = useState(start?.compare ?? "last_week");
  const [warnWhen, setWarnWhen] = useState(start?.warn_above != null ? "above" : start?.warn_below != null ? "below" : "");
  const [level, setLevel] = useState(start?.warn_above ?? start?.warn_below ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  const filters: Record<string, unknown> = {};
  if (area.length) filters.area = area;
  if (payment) filters.payment_method = payment;
  const warn_above = warnWhen === "above" && level ? String(Number(level)) : null;
  const warn_below = warnWhen === "below" && level ? String(Number(level)) : null;
  const spec = { name: name.trim() || "Preview", panel, measure, filters, period, compare } as unknown as FigureSpec;
  const preview = usePreviewFigure(useDebouncedSpec(spec));
  const shown = preview.data ? customValue(preview.data, compare) : null;
  const value = preview.data?.value == null ? null : Number(preview.data.value);
  const warning =
    value !== null && ((warn_above !== null && value > Number(warn_above)) || (warn_below !== null && value < Number(warn_below)));

  return (
    <Drawer title={figure ? "Edit figure" : "New figure"} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim().length < 2) return setProblem("Give it a name of 2 to 40 characters.");
          setProblem(null);
          const draft: Draft = { name: name.trim(), measure, filters, period, compare, warn_above, warn_below };
          const done = {
            onSuccess: () => {
              toast(figure ? "Figure changed." : "Figure saved. Tick it to show it.");
              onClose();
            },
            onError: (error: unknown) => setProblem(errorMessage(error, "The figure could not be saved.")),
          };
          if (figure) {
            const body = changes(draftOf(figure), draft);
            if (Object.keys(body).length === 0) return onClose();
            update.mutate({ id: figure.id, body: body as never }, done);
          } else {
            create.mutate({ ...spec, ...draft } as FigureSpec, done);
          }
        }}
      >
        <Field label="Name" hint="What it says on the dashboard, like “Kalibo sales today”.">
          <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Measure">
          <Select value={measure} onChange={(e) => setMeasure(e.target.value)}>
            {measures.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-semibold">Areas (leave empty for all)</legend>
          {(areas.data ?? []).map((a) => (
            <label key={a.id} className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={area.includes(a.id)}
                onChange={() => setArea(area.includes(a.id) ? area.filter((x) => x !== a.id) : [...area, a.id])}
                className="size-4 accent-[var(--ad-green)]"
              />
              {a.name}
            </label>
          ))}
        </fieldset>
        <Field label="Payment method">
          <Select value={payment} onChange={(e) => setPayment(e.target.value)}>
            <option value="">Any</option>
            <option value="cod">Cash on delivery</option>
            <option value="online">Online payment</option>
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Period">
            <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Compare with">
            <Select value={compare} onChange={(e) => setCompare(e.target.value)}>
              {COMPARE_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Warn when">
            <Select value={warnWhen} onChange={(e) => setWarnWhen(e.target.value)}>
              <option value="">Never</option>
              <option value="above">Above a level</option>
              <option value="below">Below a level</option>
            </Select>
          </Field>
          <Field label="Warning level">
            <Input inputMode="decimal" disabled={!warnWhen} value={level} onChange={(e) => setLevel(e.target.value.replace(/[^\d.]/g, ""))} />
          </Field>
        </div>
        <div aria-live="polite" className="grid gap-0.5 rounded-xl border border-ad-line bg-ad-raised p-4">
          <span className="text-sm text-ad-muted">{name.trim() || "Preview"}</span>
          <span className={cn("ad-num text-[24px] font-semibold", warning && "text-ad-amber-ink")}>
            {preview.isPending ? "…" : shown ? shown.text : "–"}
          </span>
          {shown?.note && <span className="text-xs text-ad-muted">{shown.note}</span>}
          {preview.isError && <span className="text-xs text-ad-red">The preview could not be worked out.</span>}
        </div>
        {problem && (
          <p role="alert" className="text-sm text-ad-red">
            {problem}
          </p>
        )}
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {figure ? "Save changes" : "Save figure"}
        </Button>
      </form>
    </Drawer>
  );
}
