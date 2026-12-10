"use client";

/**
 * UI8-5 Build a figure from safe pieces: a measure, optional filters (areas,
 * payment method), a period and a comparison, with a live preview. The cash
 * panel only offers money measures.
 */
import { useState } from "react";

import { type FigureSpec, useAdminAreas, useCreateFigure, usePreviewFigure } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { COMPARE_OPTIONS, MEASURE_OPTIONS, PERIOD_OPTIONS } from "../desk/figures";
import { customValue } from "../desk/Stats";
import { Button } from "../ui/button";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { useToast } from "../ui/toast";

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

export function FigureBuilder({ panel, onClose }: { panel: "figures" | "cash"; onClose: () => void }) {
  const measures = MEASURE_OPTIONS.filter((m) => (m.panels as readonly string[]).includes(panel));
  const areas = useAdminAreas();
  const create = useCreateFigure();
  const toast = useToast();
  const [name, setName] = useState("");
  const [measure, setMeasure] = useState<string>(measures[0].key);
  const [area, setArea] = useState<number[]>([]);
  const [payment, setPayment] = useState("");
  const [period, setPeriod] = useState("today");
  const [compare, setCompare] = useState("last_week");
  const [problem, setProblem] = useState<string | null>(null);

  const filters: Record<string, unknown> = {};
  if (area.length) filters.area = area;
  if (payment) filters.payment_method = payment;
  const spec = { name: name.trim() || "Preview", panel, measure, filters, period, compare } as unknown as FigureSpec;
  const preview = usePreviewFigure(useDebouncedSpec(spec));
  const shown = preview.data ? customValue(preview.data, compare) : null;

  return (
    <Drawer title="New figure" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim().length < 2) return setProblem("Give it a name of 2 to 40 characters.");
          setProblem(null);
          create.mutate({ ...spec, name: name.trim() }, {
            onSuccess: () => {
              toast("Figure saved. Tick it to show it.");
              onClose();
            },
            onError: (error) => setProblem(errorMessage(error, "The figure could not be saved.")),
          });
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
        <div aria-live="polite" className="grid gap-0.5 rounded-xl border border-ad-line bg-ad-raised p-4">
          <span className="text-sm text-ad-muted">{name.trim() || "Preview"}</span>
          <span className="ad-num text-[24px] font-semibold">{preview.isPending ? "…" : shown ? shown.text : "–"}</span>
          {shown?.note && <span className="text-xs text-ad-muted">{shown.note}</span>}
          {preview.isError && <span className="text-xs text-ad-red">The preview could not be worked out.</span>}
        </div>
        {problem && (
          <p role="alert" className="text-sm text-ad-red">
            {problem}
          </p>
        )}
        <Button type="submit" disabled={create.isPending}>
          Save figure
        </Button>
      </form>
    </Drawer>
  );
}
