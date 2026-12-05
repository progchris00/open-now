"use client";

/**
 * A0 Admin sign-in (S2-01.2): the admin's mobile number and password, then
 * the 6-digit code from an authenticator app. The first time, the screen
 * shows the setup key (and a link that opens the authenticator app) before
 * asking for the code. Phone: full width. Tablet and desktop: a centered
 * card.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuthenticatorQr } from "./AuthenticatorQr";
import { RecoveryCodes } from "./RecoveryCodes";

import { type AdminLoginStep, useAdminLogin, useAdminRecovery, useAdminVerify } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";

function PasswordStep({ onDone }: { onDone: (step: AdminLoginStep) => void }) {
  const login = useAdminLogin();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        login.mutate({ mobile: mobile.trim(), password }, { onSuccess: onDone });
      }}
    >
      <Field label="Mobile number">
        <Input
          required
          inputMode="tel"
          autoComplete="username"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
        />
      </Field>
      <Field label="Password">
        <Input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {login.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(login.error, "Sign-in did not work. Try again.")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={login.isPending}>
        Continue
      </Button>
    </form>
  );
}

function CodeStep({ step }: { step: AdminLoginStep }) {
  const router = useRouter();
  const verify = useAdminVerify();
  const recovery = useAdminRecovery();
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  // A2: codes to show once after enrolment, or a warning when few are left.
  const [codes, setCodes] = useState<string[] | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const sending = useRecovery ? recovery : verify;
  const done = () => router.replace("/admin");
  const signedIn = (account: { recovery_codes?: string[]; recovery_codes_left?: number }) => {
    if (account.recovery_codes?.length) setCodes(account.recovery_codes);
    else if ((account.recovery_codes_left ?? 10) <= 3) setLeft(account.recovery_codes_left ?? 0);
    else done();
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={done} />;
  if (left !== null) {
    return (
      <div className="grid gap-3">
        <p role="alert" className="rounded-control bg-warning-soft p-3 text-warning">
          Only {left} recovery {left === 1 ? "code" : "codes"} left. Make new ones on the
          Security page.
        </p>
        <Button onClick={done}>Continue</Button>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {step.next === "enrol" && (
        <div className="grid gap-2 rounded-control bg-canvas p-3">
          <p className="font-bold">Set up your authenticator app</p>
          <p className="text-sm text-muted">
            Add Openow to an authenticator app (Google Authenticator, Microsoft
            Authenticator, Aegis…) with this key, then type the code it shows.
          </p>
          {step.otpauth_url && (
            <div className="grid justify-items-start gap-1">
              <AuthenticatorQr url={step.otpauth_url} />
              <p className="text-sm text-muted">Scan this with the app, or type the key below.</p>
            </div>
          )}
          <p className="font-mono text-lg tracking-wider break-all">{step.secret}</p>
          {step.otpauth_url && (
            <a href={step.otpauth_url} className={buttonVariants({ variant: "secondary" })}>
              Add to my authenticator app
            </a>
          )}
        </div>
      )}
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          sending.mutate(code.trim(), { onSuccess: signedIn });
        }}
      >
        {useRecovery ? (
          <Field label="Recovery code">
            <Input
              required
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        ) : (
          <Field label="6-digit code from your authenticator app">
            <Input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
        )}
        {sending.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(sending.error, "That code did not work. Try the new one.")}
          </p>
        )}
        <Button type="submit" size="lg" disabled={sending.isPending}>
          Sign in
        </Button>
        {step.next === "code" && (
          <Button
            variant="ghost"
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

export function AdminLogin() {
  const [step, setStep] = useState<AdminLoginStep | null>(null);
  return (
    <Card className="mx-auto grid w-full gap-4 md:max-w-[30rem]">
      <h1 className="text-2xl font-bold">Admin sign-in</h1>
      {step ? <CodeStep step={step} /> : <PasswordStep onDone={setStep} />}
    </Card>
  );
}
