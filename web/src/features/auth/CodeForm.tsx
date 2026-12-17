"use client";

/**
 * C3b Text code (S1-10.2): the mobile number, then the 6-digit code sent
 * by SMS. Phone: full-width fields with the button at the bottom.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";

import { type Account, useRequestCode, useVerifyCode } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

import { isPhMobile } from "./phone";

const phoneSchema = z.object({
  mobile: z.string().refine(isPhMobile, {
    message: "Enter a Philippine mobile number, like 0917 123 4567.",
  }),
});

const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6 digits from the text."),
});

/** Seconds left until `deadline` (a Date.now() timestamp), ticking each second. */
function useCountdown(deadline: number | null): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () =>
      setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return left;
}

type CodeFormProps = { onSignedIn: (account: Account) => void };

export function CodeForm({ onSignedIn }: CodeFormProps) {
  const [mobile, setMobile] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const requestCode = useRequestCode();
  const verify = useVerifyCode();
  const left = useCountdown(resendAt);

  const phoneForm = useForm({ resolver: zodResolver(phoneSchema), defaultValues: { mobile: "" } });
  const codeForm = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });

  const send = (number: string) =>
    requestCode.mutate(number, {
      onSuccess: (sent) => {
        setMobile(number);
        setResendAt(Date.now() + sent.resend_in_seconds * 1000);
      },
    });

  if (mobile === null) {
    return (
      <form
        noValidate
        className="grid gap-4"
        onSubmit={phoneForm.handleSubmit(({ mobile: number }) => send(number))}
      >
        <Field label="Mobile number" error={phoneForm.formState.errors.mobile?.message}>
          <Input
            autoComplete="tel"
            inputMode="tel"
            placeholder="0917 123 4567"
            aria-invalid={Boolean(phoneForm.formState.errors.mobile)}
            {...phoneForm.register("mobile")}
          />
        </Field>
        {requestCode.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(requestCode.error, "The code could not be sent. Try again.")}
          </p>
        )}
        <Button type="submit" size="lg" disabled={requestCode.isPending}>
          {requestCode.isPending ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={codeForm.handleSubmit(({ code }) =>
        verify.mutate({ mobile, code }, { onSuccess: (account) => onSignedIn(account) }),
      )}
    >
      <p className="text-muted">We texted a code to {mobile}.</p>
      <Field label="6-digit code" error={codeForm.formState.errors.code?.message}>
        <Input
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={6}
          className="text-center text-2xl tracking-[0.5em]"
          aria-invalid={Boolean(codeForm.formState.errors.code)}
          {...codeForm.register("code")}
        />
      </Field>
      {verify.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(verify.error, "Signing in failed. Try again.")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={verify.isPending}>
        {verify.isPending ? "Checking…" : "Sign in"}
      </Button>
      <div className="flex justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => setMobile(null)}>
          Change number
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={left > 0 || requestCode.isPending}
          onClick={() => send(mobile)}
        >
          {left > 0 ? `Resend code in ${left}s` : "Resend code"}
        </Button>
      </div>
    </form>
  );
}
