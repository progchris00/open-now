"use client";

/**
 * M2c Store hours (S2-05.2): the usual week and the own-rider setting.
 * M7: quick fills, split hours (a second range per day) and planned closures.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type Hours, useHours, useSetHours } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function HoursForm() {
  const hours = useHours();

  if (hours.isPending) return <LoadingState />;
  if (hours.isError) {
    return <ErrorState message="Hours could not be loaded." onRetry={() => void hours.refetch()} />;
  }
  return <HoursEditor initial={hours.data} />;
}

function HoursEditor({ initial }: { initial: Hours }) {
  const setHours = useSetHours();
  const [draft, setDraft] = useState<Hours>(initial);

  type Day = Hours["days"][number];
  const update = (day: number, change: Partial<Day>) =>
    setDraft({
      ...draft,
      days: draft.days.map((row) => (row.day === day ? { ...row, ...change } : row)),
    });
  const copyMonday = (days: number[]) => {
    const monday = draft.days.find((row) => row.day === 0)!;
    setDraft({
      ...draft,
      days: draft.days.map((row) =>
        days.includes(row.day) ? { ...monday, day: row.day } : row,
      ),
    });
  };
  const closeSundays = () =>
    update(6, { closed: true, opens: null, closes: null, opens2: null, closes2: null });

  return (
    <Card className="grid gap-4">
      <h1 className="text-2xl font-bold">Store hours</h1>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => copyMonday([1, 2, 3, 4, 5])}>
          Same hours Monday to Saturday
        </Button>
        <Button size="sm" variant="secondary" onClick={() => copyMonday([1, 2, 3, 4, 5, 6])}>
          Copy Monday to all
        </Button>
        <Button size="sm" variant="secondary" onClick={closeSundays}>
          Closed on Sundays
        </Button>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setHours.mutate(draft);
        }}
      >
        {draft.days.map((row) => (
          <fieldset
            key={row.day}
            className="grid grid-cols-[7rem_1fr] items-center gap-2 md:grid-cols-[9rem_8rem_8rem_auto]"
          >
            <legend className="sr-only">{DAYS[row.day]}</legend>
            <span className="font-bold">{DAYS[row.day]}</span>
            <label className="flex items-center gap-2 md:order-last">
              <input
                type="checkbox"
                aria-label={`Closed on ${DAYS[row.day]}`}
                checked={row.closed}
                onChange={(event) =>
                  update(row.day, {
                    closed: event.target.checked,
                    opens: event.target.checked ? null : (row.opens ?? "08:00"),
                    closes: event.target.checked ? null : (row.closes ?? "17:00"),
                    opens2: null,
                    closes2: null,
                  })
                }
                className="size-4 accent-brand"
              />
              Closed
            </label>
            {!row.closed && (
              <>
                <Input
                  type="time"
                  aria-label={`${DAYS[row.day]} opens`}
                  value={row.opens ?? ""}
                  onChange={(event) => update(row.day, { opens: event.target.value })}
                />
                <Input
                  type="time"
                  aria-label={`${DAYS[row.day]} closes`}
                  value={row.closes ?? ""}
                  onChange={(event) => update(row.day, { closes: event.target.value })}
                />
                {row.opens2 != null ? (
                  <>
                    <span className="text-sm text-muted md:col-start-2">and again</span>
                    <Input
                      type="time"
                      aria-label={`${DAYS[row.day]} opens again`}
                      value={row.opens2 ?? ""}
                      onChange={(event) => update(row.day, { opens2: event.target.value })}
                    />
                    <Input
                      type="time"
                      aria-label={`${DAYS[row.day]} closes again`}
                      value={row.closes2 ?? ""}
                      onChange={(event) => update(row.day, { closes2: event.target.value })}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => update(row.day, { opens2: null, closes2: null })}
                    >
                      Remove break
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Add a break on ${DAYS[row.day]}`}
                    onClick={() => update(row.day, { opens2: "16:00", closes2: "21:00" })}
                  >
                    Add a break
                  </Button>
                )}
              </>
            )}
          </fieldset>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.uses_own_rider}
            onChange={(event) => setDraft({ ...draft, uses_own_rider: event.target.checked })}
            className="size-4 accent-brand"
          />
          We deliver with our own rider (no pickup payment; the service fee still applies)
        </label>
        {setHours.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(setHours.error, "Hours could not be saved.")}
          </p>
        )}
        {setHours.isSuccess && <p className="text-brand">Hours saved.</p>}
        <Button type="submit" disabled={setHours.isPending}>
          Save hours
        </Button>
      </form>
    </Card>
  );
}
