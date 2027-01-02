"use client";

/**
 * G2: one way to confirm important actions everywhere.
 *
 * - useConfirm() opens a confirm dialog and resolves { ok, reason? }:
 *   plain, danger, with a required reason (preset choices; "Other" needs at
 *   least 5 characters) or type-to-confirm for what can't be undone.
 * - useUndo() shows a 5-second "Undo" toast for frequent, reversible actions,
 *   instead of a dialog.
 *
 * Rule (CONTRIBUTING.md): confirm what moves money, affects another person or
 * can't be undone; undo toast for frequent reversible actions; nothing for
 * safe actions. A reason typed here is also required by the API.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Button } from "./button";
import { Input, Textarea } from "./field";
import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

export type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Preset reasons; the last one named "Other" asks for text. */
  reasons?: string[];
  typeToConfirm?: string;
};

export type ConfirmResult = { ok: boolean; reason?: string };

type Pending = ConfirmOptions & { resolve: (result: ConfirmResult) => void };
type Toast = { message: string; onUndo: () => void; id: number };

type ContextValue = {
  confirm: (options: ConfirmOptions) => Promise<ConfirmResult>;
  undo: (message: string, onUndo: () => void) => void;
};

const ConfirmContext = createContext<ContextValue | null>(null);

export const UNDO_MS = 5_000;
const OTHER = msg("Other");
const MIN_OTHER = 5;

function ConfirmDialog({ pending, onDone }: { pending: Pending; onDone: (r: ConfirmResult) => void }) {
  const t = useT();
  const titleId = useId();
  const reasonId = useId();
  const typeId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [typed, setTyped] = useState("");

  useEffect(() => {
    opener.current = document.activeElement;
    cancel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDone({ ok: false });
    };
    document.addEventListener("keydown", onKey);
    const back = opener.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      if (back instanceof HTMLElement) back.focus();
    };
  }, [onDone]);

  const needsReason = Boolean(pending.reasons?.length);
  const reason = choice === OTHER ? text.trim() : choice;
  const reasonOk = !needsReason || (choice === OTHER ? reason.length >= MIN_OTHER : Boolean(choice));
  const typedOk = !pending.typeToConfirm || typed.trim() === pending.typeToConfirm;

  return (
    <div className="fixed inset-0 z-60 flex items-end justify-center md:items-center">
      <button
        type="button"
        aria-label={t("Close")}
        tabIndex={-1}
        onClick={() => onDone({ ok: false })}
        className="absolute inset-0 bg-scrim/40"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative grid w-full gap-4 rounded-t-card bg-surface p-5 md:max-w-md md:rounded-card"
      >
        <h2 id={titleId} className="text-xl font-bold">
          {pending.title}
        </h2>
        {pending.body && <div className="text-muted">{pending.body}</div>}
        {needsReason && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-bold">{t("Why?")}</legend>
            <div className="flex flex-wrap gap-2">
              {pending.reasons!.map((item) => (
                <label
                  key={item}
                  className="flex items-center gap-2 rounded-control border border-line px-3 py-2"
                >
                  <input
                    type="radio"
                    name="confirm-reason"
                    checked={choice === item}
                    onChange={() => setChoice(item)}
                    className="accent-brand"
                  />
                  {t(item)}
                </label>
              ))}
            </div>
            {choice === OTHER && (
              <label htmlFor={reasonId} className="grid gap-1">
                <span className="text-sm font-bold">{t("Reason")}</span>
                <Textarea id={reasonId} rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
            )}
          </fieldset>
        )}
        {pending.typeToConfirm && (
          <label htmlFor={typeId} className="grid gap-1">
            <span className="text-sm font-bold">{t("Type {word} to confirm", { word: pending.typeToConfirm })}</span>
            <Input id={typeId} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button ref={cancel} variant="secondary" onClick={() => onDone({ ok: false })}>
            {pending.cancelLabel ?? t("Cancel")}
          </Button>
          <Button
            variant={pending.danger ? "danger" : "primary"}
            disabled={!reasonOk || !typedOk}
            onClick={() => onDone(needsReason ? { ok: true, reason } : { ok: true })}
          >
            {pending.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [pending, setPending] = useState<Pending | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<ConfirmResult>((resolve) => setPending({ ...options, resolve })),
    [],
  );
  const undo = useCallback((message: string, onUndo: () => void) => {
    setToast({ message, onUndo, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const done = useCallback(
    (result: ConfirmResult) => {
      pending?.resolve(result);
      setPending(null);
    },
    [pending],
  );

  return (
    <ConfirmContext.Provider value={{ confirm, undo }}>
      {children}
      {pending && <ConfirmDialog pending={pending} onDone={done} />}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-60 flex justify-center px-4 xl:bottom-6">
        {toast && (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-4 rounded-card bg-ink px-4 py-3 text-on-fill shadow-lg"
          >
            <span>{toast.message}</span>
            <button
              type="button"
              className="font-bold underline"
              onClick={() => {
                toast.onUndo();
                setToast(null);
              }}
            >
              {t("Undo")}
            </button>
          </div>
        )}
      </div>
    </ConfirmContext.Provider>
  );
}

function useConfirmContext(): ContextValue {
  const value = useContext(ConfirmContext);
  if (!value) throw new Error("ConfirmProvider is missing");
  return value;
}

export function useConfirm() {
  return useConfirmContext().confirm;
}

export function useUndo() {
  return useConfirmContext().undo;
}
