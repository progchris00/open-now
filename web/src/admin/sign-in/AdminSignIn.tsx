"use client";

/**
 * UI4-1 Admin sign-in: mobile number and password, then the code from an
 * authenticator app (or a recovery code). Same endpoints as before. Errors
 * never say which of the number or the password was wrong. After sign-in
 * the admin goes back to ?next= (an /admin page only) or the desk.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AdminLoginStep, useAdminLogin, useAdminRecovery, useAdminVerify } from "@/api/auth";
import { ApiError } from "@/api/client";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";
import { RecoveryCodesPanel as RecoveryCodes } from "../security/RecoveryCodesPanel";

import { Button, adButton } from "../ui/button";
import { Field, Input } from "../ui/field";
import { OtpInput } from "../ui/otp";
import { Slideshow } from "./Slideshow";

/** Only an admin page; anything else (another site, //host) goes to the desk. */
export function safeNext(next: string | null): string {
  return next && /^\/admin(\/|$|\?)/.test(next) && !next.startsWith("/admin/login") ? next : "/admin";
}

function passwordError(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  if (error instanceof ApiError && error.status < 500) return "Mobile number or password is wrong.";
  return "Can't reach Openow. Check the connection and try again.";
}

function codeError(error: unknown, recovery: boolean): string {
  if (error instanceof ApiError && error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  if (error instanceof ApiError && error.status < 500) {
    return recovery ? "That recovery code didn't work. Each code works once." : "That code didn't work. Codes change every 30 seconds.";
  }
  return "Can't reach Openow. Check the connection and try again.";
}

function PasswordStep({ onDone }: { onDone: (step: AdminLoginStep) => void }) {
  const login = useAdminLogin();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (login.isPending) return;
        login.mutate({ mobile: mobile.trim(), password }, { onSuccess: onDone });
      }}
    >
      <Field label="Mobile number">
        <Input
          required
          name="username"
          inputMode="tel"
          autoComplete="username"
          placeholder="09XX XXX XXXX"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
        />
      </Field>
      <div className="grid gap-1.5">
        <Field label="Password">
          <Input
            required
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm text-ad-muted">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show password
        </label>
      </div>
      {login.isError && (
        <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 text-ad-red">
          {passwordError(login.error)}
        </p>
      )}
      <Button type="submit" size="lg" disabled={login.isPending}>
        {login.isPending ? "Checking…" : "Continue"}
      </Button>
    </form>
  );
}

function CodeStep({ step, next }: { step: AdminLoginStep; next: string }) {
  const router = useRouter();
  const verify = useAdminVerify();
  const recovery = useAdminRecovery();
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const sending = useRecovery ? recovery : verify;
  const done = () => router.replace(next);
  const signedIn = (account: { recovery_codes?: string[]; recovery_codes_left?: number }) => {
    if (account.recovery_codes?.length) setCodes(account.recovery_codes);
    else if ((account.recovery_codes_left ?? 10) <= 3) setLeft(account.recovery_codes_left ?? 0);
    else done();
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={done} />;
  if (left !== null) {
    return (
      <div className="grid gap-3">
        <p role="alert" className="rounded-lg bg-ad-amber-soft p-3 text-ad-amber-ink">
          Only {left} recovery {left === 1 ? "code" : "codes"} left. Make new ones on the Security page.
        </p>
        <Button onClick={done}>Continue</Button>
      </div>
    );
  }
  return (
    <div className="grid gap-5">
      {step.next === "enrol" && (
        <section aria-labelledby="enrol-title" className="grid gap-3 rounded-xl bg-ad-raised p-4">
          <h2 id="enrol-title" className="font-bold">
            Set up your authenticator app
          </h2>
          <p className="text-sm text-ad-muted">
            Add Openow to an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis) with this key,
            then type the code it shows.
          </p>
          {step.otpauth_url && <AuthenticatorQr url={step.otpauth_url} />}
          <p className="ad-num text-lg font-semibold tracking-wider break-all">{step.secret}</p>
          {step.otpauth_url && (
            <a href={step.otpauth_url} className={adButton({ variant: "secondary" })}>
              Add to my authenticator app
            </a>
          )}
        </section>
      )}
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (sending.isPending) return;
          if (!useRecovery && code.length !== 6) return;
          sending.mutate(code.trim(), { onSuccess: signedIn });
        }}
      >
        {useRecovery ? (
          <Field label="Recovery code" hint="One of the codes you saved when you set up the app.">
            <Input required autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
        ) : (
          <OtpInput
            label="6-digit code from your authenticator app"
            value={code}
            onChange={setCode}
            invalid={sending.isError}
            disabled={sending.isPending}
            onComplete={(full) => {
              if (!sending.isPending) sending.mutate(full, { onSuccess: signedIn });
            }}
          />
        )}
        {sending.isError && (
          <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 text-ad-red">
            {codeError(sending.error, useRecovery)}
          </p>
        )}
        <Button type="submit" size="lg" disabled={sending.isPending}>
          Sign in
        </Button>
        {step.next === "code" && (
          <Button
            variant="quiet"
            onClick={() => {
              setUseRecovery((on) => !on);
              setCode("");
            }}
          >
            {useRecovery ? "Use the authenticator app" : "Use a recovery code instead"}
          </Button>
        )}
      </form>
    </div>
  );
}

export function AdminSignIn() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const idleMinutes = Number(params.get("mins")) || 30;
  const [step, setStep] = useState<AdminLoginStep | null>(null);
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside aria-label="About Openow" className="hidden h-screen border-r border-ad-line bg-ad-surface p-10 lg:sticky lg:top-0 lg:block xl:p-14">
        <Slideshow />
      </aside>
      <main id="content" className="grid place-items-center px-4 py-10 md:px-10">
        <div className="grid w-full max-w-[26rem] gap-8">
          <div className="grid gap-2">
            <p className="text-lg font-bold text-ad-green">Openow admin</p>
            <h1 className="text-[30px] leading-tight font-bold">
              {step ? "Enter your authenticator code" : "Sign in to the desk"}
            </h1>
            <p className="text-ad-muted">
              {step ? "Step 2 of 2. The code changes every 30 seconds." : "Step 1 of 2. For Openow staff only."}
            </p>
          </div>
          {params.get("why") === "idle" && !step && (
            <p role="status" className="rounded-lg bg-ad-raised p-3 text-ad-ink">
              You were signed out after {idleMinutes} minutes without activity.
            </p>
          )}
          {step ? <CodeStep step={step} next={next} /> : <PasswordStep onDone={setStep} />}
        </div>
      </main>
    </div>
  );
}
