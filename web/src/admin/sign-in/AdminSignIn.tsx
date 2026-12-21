"use client";

/**
 * UI4-1 Admin sign-in: mobile number and password, then the code from an
 * authenticator app (or a recovery code). Same endpoints as before. Errors
 * never say which of the number or the password was wrong. After sign-in
 * the admin goes back to ?next= (an /admin page only) or the desk.
 */
import { Check, Eye, EyeOff, LockKeyhole, Moon, ShieldCheck, Smartphone, Sun } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AdminLoginStep, useAdminLogin, useAdminRecovery, useAdminVerify } from "@/api/auth";
import { ApiError } from "@/api/client";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";
import { cn } from "@/lib/cn";

import { useAdminTheme } from "../AdminRoot";
import { RecoveryCodesPanel as RecoveryCodes } from "../security/RecoveryCodesPanel";

import { Button, adButton } from "../ui/button";
import { Field, Input } from "../ui/field";
import { OtpInput } from "../ui/otp";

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
      <div className="relative">
        <Field label="Mobile number">
          <Input
            required
            name="username"
            inputMode="tel"
            autoComplete="username"
            placeholder="09XX XXX XXXX"
            className="min-h-13 rounded-xl pl-11 text-base"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
          />
        </Field>
        <Smartphone aria-hidden="true" className="pointer-events-none absolute bottom-4 left-3.5 size-5 text-ad-muted" />
      </div>
      {/* UI45-1: the eye sits inside the field, at the right. */}
      <div className="relative">
        <Field label="Password">
          <Input
            required
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-13 rounded-xl pr-12 pl-11 text-base"
          />
        </Field>
        <LockKeyhole aria-hidden="true" className="pointer-events-none absolute bottom-4 left-3.5 size-5 text-ad-muted" />
        <button
          type="button"
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => setShow((on) => !on)}
          className="absolute right-1.5 bottom-1.5 grid size-10 place-content-center rounded-md text-ad-muted hover:bg-ad-raised hover:text-ad-ink"
        >
          {show ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
        </button>
      </div>
      {login.isError && (
        <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 text-ad-red">
          {passwordError(login.error)}
        </p>
      )}
      <Button type="submit" size="lg" disabled={login.isPending} className="mt-1 min-h-13 rounded-xl text-base">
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
            Add Openow to an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis) with this key, then type the code it shows.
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
  const at = step ? 1 : 0;
  return (
    // UI45-2: one wide card centred on the ink screen. A soft green glow gives the page depth;
    // a thin gold edge tops the card. min-h-dvh with padding (not fixed centring), so the keyboard can scroll the page.
    <main id="content" className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-ad-surface px-4 pt-20 pb-10 sm:px-8 sm:py-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_50%_-10%,rgb(46_160_110/0.14),transparent_70%),radial-gradient(40rem_30rem_at_50%_110%,rgb(214_160_60/0.08),transparent_70%)]"
      />
      <ThemeSwitch />
      <div className="grid w-full max-w-[34rem] grid-cols-[minmax(0,1fr)] gap-6">
        <div
          data-card
          className="relative grid w-full max-w-[34rem] grid-cols-[minmax(0,1fr)] gap-7 overflow-hidden rounded-[1.75rem] border border-ad-line bg-ad-surface px-5 py-9 shadow-[0_30px_70px_-30px_rgb(16_32_26/0.35)] sm:px-12 sm:py-12"
        >
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-ad-amber to-transparent" />
          <div className="grid justify-items-center gap-5 text-center">
            <div className="grid h-14 place-content-center rounded-2xl bg-ad-bar px-6 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
              <Image src="/admin/logo/openow-logo-dark.png" alt="Openow" width={148} height={32} className="h-7 w-auto" priority />
            </div>
            <StepGuide at={at} />
            <div className="grid justify-items-center gap-2">
              <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-[2.25rem]">
                {step ? "Enter your authenticator code" : "Sign in to the desk"}
              </h1>
              <p className="max-w-[24rem] text-ad-muted">{step ? "The code changes every 30 seconds." : "Use your Openow staff number and password."}</p>
            </div>
          </div>
          {params.get("why") === "idle" && !step && (
            <p role="status" className="rounded-xl bg-ad-raised p-3 text-ad-ink">
              You were signed out after {idleMinutes} minutes without activity.
            </p>
          )}
          {step ? <CodeStep step={step} next={next} /> : <PasswordStep onDone={setStep} />}
        </div>
        <p className="flex items-center justify-center gap-2 text-center text-sm text-ad-muted">
          <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-ad-amber-ink" />
          For Openow staff.
        </p>
      </div>
    </main>
  );
}

/** UI45-3: Light or Dark, top right; the choice is the same one the desk keeps. */
function ThemeSwitch() {
  const { theme, setMode } = useAdminTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="absolute top-4 right-4 flex gap-1 rounded-full border border-ad-line bg-ad-surface p-1 shadow-sm sm:top-6 sm:right-6"
    >
      {(
        [
          { value: "light", label: "Light", icon: Sun },
          { value: "dark", label: "Dark", icon: Moon },
        ] as const
      ).map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => setMode(value)}
          className={cn(
            "flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-ad-muted hover:text-ad-ink",
            theme === value && "bg-ad-ink text-ad-surface hover:text-ad-surface",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

const STEPS = ["Password", "Authenticator code"];

/**
 * UI45-5: the two sign-in steps side by side, joined by a line. The current
 * step is a filled circle with its number; a done step turns to a check.
 */
function StepGuide({ at }: { at: number }) {
  return (
    <ol aria-label="Sign-in steps" className="flex w-full max-w-[22rem] items-center gap-3 max-sm:items-start">
      {STEPS.map((label, index) => {
        const done = index < at;
        const now = index === at;
        return (
          <li key={label} aria-current={now ? "step" : undefined} className={cn("flex items-center gap-3", index > 0 ? "min-w-0 flex-1" : "shrink-0")}>
            {index > 0 && (
              <span aria-hidden="true" className={cn("h-0.5 min-w-6 flex-1 rounded-full max-sm:mt-3.5", done || now ? "bg-ad-green" : "bg-ad-line")} />
            )}
            <span className={cn("flex items-center gap-2 max-sm:flex-col max-sm:gap-1 max-sm:text-center", index > 0 ? "min-w-0" : "shrink-0")}>
              <span
                className={cn(
                  "grid size-7 shrink-0 place-content-center rounded-full text-sm font-bold",
                  done && "bg-ad-green text-ad-surface",
                  now && "bg-ad-ink text-ad-surface ring-4 ring-ad-green/20",
                  !done && !now && "border border-ad-line text-ad-muted",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-4" strokeWidth={3} /> : index + 1}
              </span>
              <span className={cn("text-sm leading-tight max-sm:text-xs", now ? "font-bold text-ad-ink" : "font-semibold text-ad-muted")}>
                {label}
                {done && <span className="sr-only">, done</span>}
                {now && <span className="sr-only">, now</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
