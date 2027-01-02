"use client";

/**
 * UI4-1 Admin sign-in: mobile number and password, then the code from an
 * authenticator app (or a recovery code). Same endpoints as before. Errors
 * never say which of the number or the password was wrong. After sign-in
 * the admin goes back to ?next= (an /admin page only) or the desk.
 */
import { Check, Eye, LoaderCircle, EyeOff, LockKeyhole, Moon, ShieldCheck, Smartphone, Sun } from "lucide-react";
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
      <Button type="submit" size="lg" disabled={login.isPending} aria-busy={login.isPending} className="mt-1 min-h-13 rounded-xl text-base">
        {login.isPending ? <Busy /> : "Continue"}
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
  // UI47-1: the one authored moment: a check and "Signed in", then the desk.
  const [ok, setOk] = useState(false);
  const signedIn = (account: { recovery_codes?: string[]; recovery_codes_left?: number }) => {
    if (account.recovery_codes?.length) setCodes(account.recovery_codes);
    else if ((account.recovery_codes_left ?? 10) <= 3) setLeft(account.recovery_codes_left ?? 0);
    else {
      setOk(true);
      window.setTimeout(done, 450);
    }
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={done} />;
  if (ok) {
    return (
      <div role="status" aria-label="Signed in" className="grid justify-items-center gap-3 py-6 text-center">
        <span data-success-check aria-hidden="true" className="ad-check grid size-16 place-content-center rounded-full bg-ad-green text-ad-on-fill">
          <Check className="size-8" strokeWidth={3} />
        </span>
        <p className="text-lg font-bold">Signed in</p>
        <p className="text-ad-muted">Opening the desk…</p>
      </div>
    );
  }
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
            center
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
        <Button type="submit" size="lg" disabled={sending.isPending} aria-busy={sending.isPending} className="min-h-13 rounded-xl text-base">
          {sending.isPending ? <Busy /> : "Sign in"}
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
    // UI87-4: the UI76 town photo fills the page (it settles once); the desk's
    // name sits top-left over it; the form is a solid card anchored bottom-left.
    // Phones: the photo band with the name, the card below. Photo: Pexels 7418804.
    <main id="content" data-bg="admin" className="relative isolate grid min-h-dvh bg-[#082217]">
      <div className="absolute inset-x-0 top-0 -z-10 h-[34vh] min-h-52 overflow-hidden lg:inset-0 lg:h-auto">
        <div data-login-photo aria-hidden="true" className="m-photo pointer-events-none absolute inset-0">
          <picture>
            <source media="(max-width: 639px)" srcSet="/admin/bg/login-portrait.webp" />
            <img src="/admin/bg/login.webp" alt="" decoding="async" fetchPriority="low" className="absolute inset-0 size-full object-cover" />
          </picture>
        </div>
        <div
          data-login-scrim
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(8_34_23/0.55)_0%,rgb(8_34_23/0.15)_40%,rgb(6_26_18/0.85)_100%)] lg:bg-[linear-gradient(90deg,rgb(6_26_18/0.88)_0%,rgb(8_34_23/0.35)_45%,rgb(8_34_23/0.05)_100%)]"
        />
      </div>
      <ThemeSwitch />
      <div className="grid grid-rows-[auto_1fr] gap-6 px-4 pt-6 pb-6 sm:px-8 lg:grid-rows-[1fr_auto] lg:items-end lg:gap-10 lg:px-14 lg:py-12">
        <p className="font-[family-name:var(--font-display)] flex h-[calc(34vh-3rem)] min-h-40 items-end pb-2 lg:block lg:pb-0 text-[2rem] leading-none font-extrabold tracking-tight text-white sm:text-[2.5rem] lg:h-auto lg:self-start lg:text-[3.5rem]">
          The Openow desk
        </p>
        <div
          data-card
          className="grid w-full gap-6 rounded-[1.5rem] border border-ad-line bg-ad-surface p-6 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] sm:p-9 lg:max-w-[28rem]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="grid h-11 place-content-center rounded-xl bg-ad-bar px-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
              <Image src="/admin/logo/openow-logo-dark.png" alt="Openow" width={148} height={32} className="h-5 w-auto" priority />
            </div>
            <p className="flex items-center gap-1.5 text-sm text-ad-muted">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-ad-amber" />
              For Openow staff.
            </p>
          </div>
          <div className="grid gap-1.5">
            <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">{step ? "Enter your authenticator code" : "Sign in to the desk"}</h1>
            <p className="text-ad-muted">{step ? "The code changes every 30 seconds." : "Use your Openow staff number and password."}</p>
          </div>
          {params.get("why") === "idle" && !step && (
            <p role="status" className="rounded-xl bg-ad-raised p-3 text-ad-ink">
              You were signed out after {idleMinutes} minutes without activity.
            </p>
          )}
          {step ? <CodeStep step={step} next={next} /> : <PasswordStep onDone={setStep} />}
        </div>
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

/** UI46-1: the spinner and words while sign-in waits (a still icon under reduced motion). */
function Busy() {
  return (
    <>
      <LoaderCircle data-spinner aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
      Signing in…
    </>
  );
}
