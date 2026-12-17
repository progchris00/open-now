"use client";

/**
 * UI4: risky actions confirm with what changes (before → after), a reason
 * when one is needed, or a typed word.
 * Same promise API as the shared G2 confirm.
 */
import { createContext, type ReactNode, useCallback, useContext, useId, useRef, useState } from "react";

import { Button } from "./button";
import { Input, Textarea } from "./field";
import { useFocusTrap } from "./focus";

export type AdminConfirmOptions = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** What changes; shown side by side. */
  change?: { before: ReactNode; after: ReactNode };
  /** Preset reasons; "Other" asks for text. */
  reasons?: string[];
  typeToConfirm?: string;
  /** UI31-5: a free-text note (returned as the reason), at least `min` letters. */
  note?: { label: string; min?: number };
};

export type AdminConfirmResult = { ok: boolean; reason?: string };

type Pending = AdminConfirmOptions & { resolve: (result: AdminConfirmResult) => void };

const Context = createContext<((options: AdminConfirmOptions) => Promise<AdminConfirmResult>) | null>(null);

const OTHER = "Other";

function ConfirmDialog({ pending, onDone }: { pending: Pending; onDone: (result: AdminConfirmResult) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const cancel = useCallback(() => onDone({ ok: false }), [onDone]);
  useFocusTrap(ref, true, cancel);
  const reason = pending.note ? note.trim() : choice === OTHER ? other.trim() : choice;
  const ready =
    (!pending.note || note.trim().length >= (pending.note.min ?? 5)) &&
    (!pending.reasons?.length || (choice === OTHER ? reason.length >= 5 : Boolean(choice))) &&
    (!pending.typeToConfirm || typed === pending.typeToConfirm);

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div aria-hidden="true" className="absolute inset-0 bg-black/40" />
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={id}
        className="relative grid w-full max-w-md gap-4 rounded-2xl bg-ad-surface p-6 text-ad-ink shadow-2xl"
      >
        <h2 id={id} className="text-xl font-bold">
          {pending.title}
        </h2>
        {pending.body && <div className="text-ad-muted">{pending.body}</div>}
        {pending.change && (
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-ad-raised p-3">
              <dt className="text-ad-muted">Before</dt>
              <dd className="font-semibold">{pending.change.before}</dd>
            </div>
            <div className="rounded-lg bg-ad-green-soft p-3">
              <dt className="text-ad-muted">After</dt>
              <dd className="font-semibold">{pending.change.after}</dd>
            </div>
          </dl>
        )}
        {pending.reasons && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">Reason</legend>
            {pending.reasons.map((item) => (
              <label key={item} className="flex min-h-9 items-center gap-2">
                <input type="radio" name={`${id}-reason`} checked={choice === item} onChange={() => setChoice(item)} />
                {item}
              </label>
            ))}
            {choice === OTHER && (
              <Textarea aria-label="Other reason" rows={2} value={other} onChange={(event) => setOther(event.target.value)} />
            )}
          </fieldset>
        )}
        {pending.note && (
          <label className="grid gap-1 text-sm font-semibold">
            {pending.note.label}
            <Textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
        )}
        {pending.typeToConfirm && (
          <label className="grid gap-1 text-sm font-semibold">
            Type {pending.typeToConfirm} to confirm
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
          <Button
            variant={pending.danger ? "danger" : "primary"}
            disabled={!ready}
            onClick={() => onDone({ ok: true, reason: reason || undefined })}
          >
            {pending.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AdminConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = useCallback(
    (options: AdminConfirmOptions) =>
      new Promise<AdminConfirmResult>((resolve) => setPending({ ...options, resolve })),
    [],
  );
  const done = useCallback(
    (result: AdminConfirmResult) => {
      pending?.resolve(result);
      setPending(null);
    },
    [pending],
  );
  return (
    <Context.Provider value={confirm}>
      {children}
      {pending && <ConfirmDialog key={pending.title} pending={pending} onDone={done} />}
    </Context.Provider>
  );
}

export function useAdminConfirm() {
  const confirm = useContext(Context);
  if (!confirm) throw new Error("useAdminConfirm needs AdminConfirmProvider");
  return confirm;
}
