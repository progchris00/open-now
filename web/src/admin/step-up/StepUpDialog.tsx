"use client";

/** UI36-1: "Confirm it's you" — the authenticator code (or a recovery code) before a risky action. */
import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError, unwrap } from "@/api/client";

import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { Modal } from "../ui/modal";
import { OtpInput } from "../ui/otp";
import { setStepUpPrompt } from "./stepUp";

function problem(error: unknown): string {
  const body = error instanceof ApiError ? (error.body as { code?: string } | null) : null;
  if (body?.code === "blocked") return "Too many tries. Wait a few minutes and try again.";
  if (body?.code === "bad_code") return "That code didn't work. Codes change every 30 seconds.";
  return "Can't reach Openow. Check the connection and try again.";
}

export function StepUpDialog() {
  const [open, setOpen] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const settle = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setStepUpPrompt(
      () =>
        new Promise<boolean>((resolve) => {
          settle.current = resolve;
          setCode("");
          setError(null);
          setRecovery(false);
          setOpen(true);
        }),
    );
    return () => {
      setStepUpPrompt(null);
      // Leaving the page counts as Cancel, so nothing waits forever.
      settle.current?.(false);
      settle.current = null;
    };
  }, []);

  // Stable, so the focus trap doesn't restart (and steal focus) on every digit.
  const finish = useCallback((ok: boolean) => {
    setOpen(false);
    settle.current?.(ok);
    settle.current = null;
  }, []);
  const cancel = useCallback(() => finish(false), [finish]);

  if (!open) return null;
  const ready = recovery ? code.trim().length >= 6 : code.length === 6;
  return (
    <Modal title="Confirm it's you" size="sm" onClose={cancel}>
      <form
        className="grid gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!ready || busy) return;
          setBusy(true);
          try {
            await unwrap(api.POST("/api/admin/step-up", { body: { code: code.trim() } }));
            finish(true);
          } catch (caught) {
            setError(problem(caught));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-ad-muted">This change needs your authenticator code again. You won&apos;t be asked again for 10 minutes.</p>
        {recovery ? (
          <Field label="Recovery code">
            <Input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" autoFocus />
          </Field>
        ) : (
          <OtpInput label="Authenticator code" value={code} onChange={setCode} invalid={Boolean(error)} />
        )}
        {error && (
          <p role="alert" className="text-ad-red">
            {error}
          </p>
        )}
        <button
          type="button"
          className="justify-self-start text-sm font-semibold text-ad-green underline underline-offset-2"
          onClick={() => {
            setRecovery(!recovery);
            setCode("");
            setError(null);
          }}
        >
          {recovery ? "Use the authenticator app" : "Use a recovery code"}
        </button>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready || busy}>
            Continue
          </Button>
        </div>
      </form>
    </Modal>
  );
}
