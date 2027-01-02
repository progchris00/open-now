"use client";

/**
 * C3b Text code (S1-10.2): the mobile number, then the 6-digit code sent
 * by SMS. Phone: full-width fields with the button at the bottom.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";

import { type Account, useRequestCode, useVerifyCode } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/admin/ui/otp";

import { isPhMobile } from "./phone";
import { msg, richText } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

const phoneSchema = z.object({
  mobile: z.string().refine((raw) => isPhMobile(withZero(raw)), {
    message: msg("Enter a Philippine mobile number, like 0917 123 4567."),
  }),
});

const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, msg("Enter the 6 digits from the text.")),
});

/** UI38-2: the field shows +63, so "917 123 4567" and "0917 123 4567" both work. */
export function withZero(raw: string): string {
  const digits = raw.replace(/[\s\-().]/g, "");
  return /^9\d{9}$/.test(digits) ? `0${digits}` : raw.trim();
}

/** "09171234567" → "0917 123 4567", for reading back. */
function spaced(number: string): string {
  const digits = number.replace(/\D/g, "");
  const local = digits.startsWith("63") ? `0${digits.slice(2)}` : digits;
  return /^09\d{9}$/.test(local) ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : number;
}

/** Seconds left until `deadline` (a Date.now() timestamp), ticking each second. */
function useCountdown(deadline: number | null): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return left;
}

type CodeFormProps = { onSignedIn: (account: Account) => void };

export function CodeForm({ onSignedIn }: CodeFormProps) {
  const t = useT();
  const [mobile, setMobile] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const requestCode = useRequestCode();
  const verify = useVerifyCode();
  const left = useCountdown(resendAt);

  const phoneForm = useForm({ resolver: zodResolver(phoneSchema), defaultValues: { mobile: "" } });
  const phoneId = useId();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const submitCode = (typed = code) => {
    const checked = codeSchema.safeParse({ code: typed });
    if (!checked.success) {
      setCodeError(checked.error.issues[0]?.message ?? "Enter the 6 digits from the text.");
      return;
    }
    setCodeError(null);
    if (mobile && !verify.isPending) verify.mutate({ mobile, code: typed }, { onSuccess: (account) => onSignedIn(account) });
  };

  const send = (number: string) =>
    requestCode.mutate(number, {
      onSuccess: (sent) => {
        setMobile(number);
        setResendAt(Date.now() + sent.resend_in_seconds * 1000);
      },
    });

  if (mobile === null) {
    return (
      <form noValidate className="grid gap-4" onSubmit={phoneForm.handleSubmit(({ mobile: number }) => send(withZero(number)))}>
        <div className="grid gap-1.5">
          <label htmlFor={phoneId} className="font-semibold">
            {t("Mobile number")}
          </label>
          <div className="flex min-h-13 items-center overflow-hidden rounded-control border border-field bg-surface focus-within:border-brand focus-within:ring-3 focus-within:ring-focus/40">
            <span aria-hidden="true" className="r-num self-stretch border-r border-line bg-canvas px-3 text-lg leading-[3.25rem] font-semibold text-muted">
              +63
            </span>
            <input
              id={phoneId}
              autoComplete="tel-national"
              inputMode="tel"
              placeholder="917 123 4567"
              aria-invalid={Boolean(phoneForm.formState.errors.mobile)}
              aria-describedby={phoneForm.formState.errors.mobile ? `${phoneId}-error` : undefined}
              className="r-num min-w-0 flex-1 bg-transparent px-3 text-lg outline-none placeholder:text-muted/70"
              {...phoneForm.register("mobile")}
            />
          </div>
          {phoneForm.formState.errors.mobile && (
            <span id={`${phoneId}-error`} role="alert" className="text-sm text-danger">
              {t(phoneForm.formState.errors.mobile.message ?? "")}
            </span>
          )}
        </div>
        {requestCode.isError && (
          <p role="alert" className="text-danger">
            {t(errorMessage(requestCode.error, msg("The code could not be sent. Try again.")))}
          </p>
        )}
        <Button type="submit" size="lg" disabled={requestCode.isPending}>
          {requestCode.isPending ? t("Sending…") : t("Send code")}
        </Button>
      </form>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submitCode();
      }}
    >
      <p className="text-muted">
        {richText(t("We texted a code to {number}."), { number: <span className="r-num font-semibold text-ink">{spaced(mobile)}</span> })}
      </p>
      <OtpInput
        tone="app"
        label={t("6-digit code")}
        value={code}
        invalid={Boolean(codeError) || verify.isError}
        disabled={verify.isPending}
        onChange={setCode}
        // UI38-2: the sixth digit signs in.
        onComplete={(typed) => submitCode(typed)}
      />
      {codeError && (
        <span role="alert" className="text-sm text-danger">
          {t(codeError)}
        </span>
      )}
      {verify.isError && (
        <p role="alert" className="text-danger">
          {t(errorMessage(verify.error, msg("Signing in failed. Try again.")))}
        </p>
      )}
      <Button type="submit" size="lg" disabled={verify.isPending}>
        {verify.isPending ? t("Checking…") : t("Sign in")}
      </Button>
      <div className="flex justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setMobile(null);
            setCode("");
          }}
        >
          {t("Change number")}
        </Button>
        <Button variant="ghost" size="sm" disabled={left > 0 || requestCode.isPending} onClick={() => send(mobile)}>
          {left > 0 ? t("Resend code in {n}s", { n: left }) : t("Resend code")}
        </Button>
      </div>
    </form>
  );
}
