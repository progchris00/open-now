"use client";

/**
 * M3a/M3b Daily check-in (S2-06.2): one tap on a normal day; other hours or
 * closed (with a private reason) when needed.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type CheckIn,
  type CheckInRequest,
  useAnswerCheckIn,
  useCheckIn,
} from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { UNDO_REASONS } from "@/lib/undo-reasons";

const REASONS = [
  ["holiday", "Holiday"],
  ["personal", "Personal"],
  ["sick", "Sick"],
  ["no_stock", "No stock"],
  ["repairs", "Repairs"],
  ["other", "Other"],
];

function answered(today: CheckIn): string {
  if (today.answer === "usual") return "Open today on your usual hours.";
  if (today.answer === "different") return `Open today ${today.opens}–${today.closes}.`;
  return "Closed today. Customers cannot order.";
}

export function CheckInCard({ onAnswered }: { onAnswered?: () => void } = {}) {
  const checkIn = useCheckIn();
  const answer = useAnswerCheckIn();
  const confirm = useConfirm();
  const [mode, setMode] = useState<"ask" | "change" | "different" | "closed">("ask");
  const [opens, setOpens] = useState("08:00");
  const [closes, setCloses] = useState("12:00");
  const [reason, setReason] = useState<NonNullable<CheckInRequest["reason"]>>("holiday");
  const [message, setMessage] = useState("");
  const [days, setDays] = useState("1");

  if (checkIn.isPending) return <LoadingState />;
  if (checkIn.isError) {
    return (
      <ErrorState message="The check-in could not be loaded." onRetry={() => void checkIn.refetch()} />
    );
  }
  const today = checkIn.data;
  // M9: changing today's answer asks why (the first answer does not).
  const send = async (body: CheckInRequest, options?: { onSuccess?: () => void }) => {
    if (today.answer) {
      const why = await confirm({
        title: "Why change today's answer?",
        confirmLabel: "Change answer",
        reasons: UNDO_REASONS,
      });
      if (!why.ok) return;
      body = { ...body, change_reason: why.reason };
    }
    // The answer refetches the check-in, which can unmount this card before a
    // mutate()-level onSuccess runs; the promise still resolves, so go on from it.
    try {
      await answer.mutateAsync(body);
    } catch {
      return; // the error shows from the mutation state
    }
    options?.onSuccess?.();
  };
  const usual = today.usual_closed
    ? "usually closed today"
    : `${today.usual_opens}–${today.usual_closes}`;

  return (
    <Card className="grid gap-4">
      <h2 className="text-xl font-bold">Are you open today?</h2>
      {today.answer && mode === "ask" ? (
        <div className="grid gap-2">
          <p className="font-bold">{answered(today)}</p>
          <>
              <p className="text-sm text-muted">You can change this anytime.</p>
              <div className="flex flex-wrap gap-2">
                {today.answer === "closed" && (
                  <Button
                    size="sm"
                    disabled={answer.isPending}
                    onClick={() =>
                      send({ answer: "usual" }, { onSuccess: onAnswered })
                    }
                  >
                    Reopen today
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setMode("change")}>
                  Change answer
                </Button>
              </div>
          </>
        </div>
      ) : mode === "ask" || mode === "change" ? (
        <div className="grid gap-2 md:grid-cols-3">
          <Button size="lg" onClick={() => send({ answer: "usual" }, { onSuccess: onAnswered })}>
            Yes, usual hours ({usual})
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setMode("different")}>
            Open, different hours
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setMode("closed")}>
            Closed today
          </Button>
        </div>
      ) : mode === "different" ? (
        <form
          className="grid gap-3 md:grid-cols-3 md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            send(
              { answer: "different", opens, closes },
              {
                onSuccess: () => {
                  setMode("ask");
                  onAnswered?.();
                },
              },
            );
          }}
        >
          <Field label="Opens">
            <Input type="time" value={opens} onChange={(event) => setOpens(event.target.value)} />
          </Field>
          <Field label="Closes">
            <Input type="time" value={closes} onChange={(event) => setCloses(event.target.value)} />
          </Field>
          <Button type="submit">Open on these hours</Button>
        </form>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            send(
              { answer: "closed", reason, message, days: Number(days) || 1 },
              {
                onSuccess: () => {
                  setMode("ask");
                  onAnswered?.();
                },
              },
            );
          }}
        >
          <Field label="Reason (only Openow sees this)">
            <Select value={reason} onChange={(event) =>
                setReason(event.target.value as NonNullable<CheckInRequest["reason"]>)
              }>
              {REASONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Message for customers (optional)">
            <Input value={message} maxLength={200} onChange={(event) => setMessage(event.target.value)} />
          </Field>
          <Field label="Days closed">
            <Input
              type="number"
              min={1}
              max={30}
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setMode("ask")}>
              Back
            </Button>
            <Button type="submit" variant="danger">
              Close the shop
            </Button>
          </div>
        </form>
      )}
      {answer.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(answer.error, "Your answer could not be saved. Try again.")}
        </p>
      )}
    </Card>
  );
}
