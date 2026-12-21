"use client";

/**
 * UI4-1 Admin sign-in: mobile number and password, then the code from an
 * authenticator app (or a recovery code). Same endpoints as before. Errors
 * never say which of the number or the password was wrong. After sign-in
 * the admin goes back to ?next= (an /admin page only) or the desk.
 */
import { ClipboardList, Eye, EyeOff, ShieldCheck, UserCheck, Wallet } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type AdminLoginStep, useAdminLogin, useAdminRecovery, useAdminVerify } from "@/api/auth";
import { ApiError } from "@/api/client";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";
import { cn } from "@/lib/cn";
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
      <Field label="Mobile number">
        <Input
          required
          name="username"
          inputMode="tel"
          autoComplete="username"
          placeholder="09XX XXX XXXX"
          className="min-h-12"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
        />
      </Field>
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
            className="min-h-12 pr-12"
          />
        </Field>
        <button
          type="button"
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => setShow((on) => !on)}
          className="absolute right-1 bottom-1 grid size-10 place-content-center rounded-md text-ad-muted hover:bg-ad-raised hover:text-ad-ink"
        >
          {show ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
        </button>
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
  const at = step ? 1 : 0;
  return (
    // UI45-1: two halves on desktop. The ink desk panel says what waits inside; the form sits on paper.
    // Phones: the panel shrinks to a band with the logo. min-h-dvh with padding, so the keyboard can scroll the page.
    <main id="content" className="grid min-h-dvh grid-rows-[auto_1fr] bg-ad-bg lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-none">
      <section
        aria-labelledby="desk-title"
        data-bar
        className="flex flex-col gap-6 bg-ad-bar px-5 py-5 text-ad-bar-ink lg:sticky lg:top-0 lg:border-r lg:border-white/10 lg:h-dvh lg:justify-between lg:px-12 lg:py-12 xl:px-16"
      >
        <div className="flex items-center gap-3">
          <Image src="/admin/logo/openow-logo-dark.png" alt="Openow" width={148} height={32} className="h-7 w-auto lg:h-8" priority />
          <p className="border-l border-ad-bar-muted/40 pl-3 text-lg font-bold text-ad-bar-muted">Admin</p>
        </div>
        <div className="hidden max-w-[26rem] gap-8 lg:grid">
          <h2 id="desk-title" className="text-[2.5rem] leading-[1.1] font-extrabold tracking-tight text-ad-bar-ink">
            The Openow desk
          </h2>
          <ul className="grid gap-5 text-lg">
            {DESK.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-4">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-content-center rounded-xl bg-white/8 text-ad-amber">
                  <Icon className="size-5" />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="hidden items-center gap-2 text-sm text-ad-bar-muted lg:flex">
          <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-ad-amber" />
          For Openow staff. Sign-in needs your authenticator app.
        </p>
      </section>

      <div className="grid content-start justify-items-center px-5 pt-8 pb-10 sm:px-10 lg:place-items-center lg:content-center lg:py-16">
        <div className="grid w-full max-w-[24rem] gap-6">
          <div className="grid gap-3">
            <div className="flex items-center gap-3">
              <p className="shrink-0 text-sm font-bold text-ad-green">{`Step ${at + 1} of 2`}</p>
              <ol aria-label="Sign-in steps" className="grid flex-1 grid-cols-2 gap-1.5">
                {["Password", "Authenticator code"].map((label, index) => (
                  <li
                    key={label}
                    aria-current={index === at ? "step" : undefined}
                    className={cn("h-1 rounded-full", index < at ? "bg-ad-green" : index === at ? "bg-ad-amber" : "bg-ad-line")}
                  >
                    <span className="sr-only">{`${label}${index < at ? ", done" : index === at ? ", now" : ""}`}</span>
                  </li>
                ))}
              </ol>
            </div>
            <h1 className="text-[2rem] leading-tight font-extrabold tracking-tight">{step ? "Enter your authenticator code" : "Sign in to the desk"}</h1>
            <p className="text-ad-muted">{step ? "The code changes every 30 seconds." : "Use your Openow staff number and password."}</p>
          </div>
          {params.get("why") === "idle" && !step && (
            <p role="status" className="rounded-lg bg-ad-raised p-3 text-ad-ink">
              You were signed out after {idleMinutes} minutes without activity.
            </p>
          )}
          {step ? <CodeStep step={step} next={next} /> : <PasswordStep onDone={setStep} />}
          <p className="flex items-center gap-2 text-sm text-ad-muted lg:hidden">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-ad-amber-ink" />
            For Openow staff.
          </p>
        </div>
      </div>
    </main>
  );
}

const DESK = [
  { icon: ClipboardList, label: "Orders that need a rider" },
  { icon: UserCheck, label: "Riders and shops waiting for approval" },
  { icon: Wallet, label: "Cash, payments and monthly bills" },
];
