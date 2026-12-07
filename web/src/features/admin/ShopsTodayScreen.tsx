"use client";

/**
 * A4 Today's shops and area pause (S4-07.2): each shop's check-in answer
 * (with the private reason) and open state, and the one-tap area pause
 * with the reason customers see. Phone: the table scrolls sideways.
 * UI3-7: area chips (a paused area is marked), a summary of today's
 * answers in figure tiles, answers as badges in words, preset reasons.
 */
import { CirclePause } from "lucide-react";
import { useState } from "react";

import { useAreas } from "@/api/catalog";
import { type Area } from "@/api/catalog";
import { usePauseArea, useShopsToday } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { PageHeader } from "./ui/PageHeader";
import { StatTile } from "./ui/StatTile";

const ANSWERS: Record<string, [string, "good" | "info" | "neutral"]> = {
  usual: ["Usual hours", "good"],
  different: ["Different hours", "info"],
  closed: ["Closed today", "neutral"],
};

/** Reasons admins give most; the box stays free text. */
const PAUSE_REASONS = ["Typhoon or heavy rain", "Power outage", "Holiday", "Not enough riders"];

function PauseButton({ area }: { area: Area }) {
  const pause = usePauseArea();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (area.paused) {
    return (
      <Button variant="secondary" onClick={() => pause.mutate({ id: area.id, paused: false, reason: "" })}>
        Resume {area.name}
      </Button>
    );
  }
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Pause {area.name}
      </Button>
      {open && (
        <Dialog title={`Pause ${area.name}`} onClose={() => setOpen(false)}>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              pause.mutate(
                { id: area.id, paused: true, reason: reason.trim() },
                { onSuccess: () => setOpen(false) },
              );
            }}
          >
            <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
              {PAUSE_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={reason === preset}
                  onClick={() => setReason(preset)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm font-bold",
                    reason === preset ? "border-brand bg-brand text-surface" : "border-line bg-surface hover:bg-canvas",
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Field label="Reason customers see">
              <Input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            {pause.isError && (
              <p role="alert" className="text-danger">
                {errorMessage(pause.error, "The area could not be paused.")}
              </p>
            )}
            <Button type="submit" variant="danger" disabled={pause.isPending}>
              Pause ordering
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function ShopsTodayScreen() {
  const areas = useAreas();
  const [picked, setPicked] = useState<number | null>(null);
  const areaId = picked ?? areas.data?.[0]?.id ?? null;
  const shops = useShopsToday(areaId);
  const area = areas.data?.find((item) => item.id === areaId);

  if (areas.isPending) return <LoadingState skeleton />;
  if (areas.isError) return <ErrorState message="Areas could not be loaded." />;

  const rows = shops.data ?? [];
  const open = rows.filter((shop) => shop.is_open).length;
  const closed = rows.filter((shop) => shop.answer === "closed").length;
  const silent = rows.filter((shop) => !shop.answer).length;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Today's shops"
        description="Each shop's check-in answer for today, and pausing a whole area when it must stop."
        actions={area && <PauseButton area={area} />}
      >
        <div role="group" aria-label="Area" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {areas.data.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === areaId}
              onClick={() => setPicked(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-bold",
                item.id === areaId ? "border-brand bg-brand text-surface" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              {item.name}
              {item.paused && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-1.5 text-xs",
                    item.id === areaId ? "bg-surface/20 text-surface" : "bg-warning-soft text-warning",
                  )}
                >
                  <CirclePause aria-hidden="true" className="size-3" />
                  Paused
                </span>
              )}
            </button>
          ))}
        </div>
      </PageHeader>
      {area?.paused && (
        <p role="alert" className="flex items-start gap-2 rounded-card border border-warning bg-warning-soft px-4 py-3 font-bold text-warning">
          <CirclePause aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          {area.name} is paused: {area.pause_reason}
        </p>
      )}
      {shops.data && shops.data.length > 0 && (
        <div role="group" aria-label="Today so far" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Open now" value={open} hint={`of ${rows.length} shops`} />
          <StatTile label="Answered" value={rows.length - silent} hint="checked in today" />
          <StatTile label="Closed today" value={closed} hint="said they're closed" />
          <StatTile
            label="No answer yet"
            value={silent}
            tone={silent > 0 ? "warning" : "default"}
            hint={silent > 0 ? "haven't checked in" : "everyone answered"}
          />
        </div>
      )}
      {shops.isPending && <LoadingState skeleton />}
      {shops.data?.length === 0 && <EmptyState title="No shops in this area." />}
      {shops.data && shops.data.length > 0 && (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-label text-muted">
              <tr>
                <th className="px-4 py-3">Shop</th>
                <th className="px-4 py-3">Check-in</th>
                <th className="px-4 py-3">Open now</th>
              </tr>
            </thead>
            <tbody>
              {shops.data.map((shop) => {
                const answer = shop.answer ? ANSWERS[shop.answer] : null;
                return (
                  <tr key={shop.id} className="border-t border-line hover:bg-canvas/60">
                    <td className="px-4 py-3 font-bold">{shop.name}</td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {answer ? (
                          <Badge tone={answer[1]} dot>
                            {answer[0]}
                          </Badge>
                        ) : (
                          <Badge tone="warning" dot>
                            No answer yet
                          </Badge>
                        )}
                        {shop.reason && <span className="text-muted">Private reason: {shop.reason}</span>}
                        {shop.message && <span className="text-muted">“{shop.message}”</span>}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={shop.is_open ? "good" : "neutral"} dot>
                        {shop.is_open ? "Open" : "Closed"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
