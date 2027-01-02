"use client";

/**
 * UI34-2 / UI35: a new admin opens the setup link from their text and sets
 * up in one sitting:
 *   1. the authenticator app (QR or key, then a code to confirm it),
 *   2. a password,
 *   3. their recovery codes, shown once,
 * then straight into the desk with the role a Full admin gave them.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { useAdminSetup, useAdminSetupAuthenticator, useAdminSetupStart } from "@/api/admin";
import { ApiError } from "@/api/client";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";

import { RecoveryCodesPanel } from "../security/RecoveryCodesPanel";
import { strength } from "../security/SecurityDesk";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { OtpInput } from "../ui/otp";

const EXPIRED = "This link has expired or was already used. Ask a Full admin to send a new one.";

function problem(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return "Too many tries. Wait 15 minutes and try again.";
  const body = error instanceof ApiError ? (error.body as { code?: string; detail?: string } | null) : null;
  if (body?.code === "link_expired") return EXPIRED;
  if (body?.code === "bad_code") return "That code didn't work. Codes change every 30 seconds.";
  if (body?.code === "weak_password") return body.detail ?? "Choose a stronger password.";
  if (body?.code === "authenticator_first") return "Set up the authenticator app first. Reload this page.";
  return "Can't reach Openow. Check the connection and try again.";
}

function AppStep({ token, secret, url, onDone }: { token: string; secret: string; url: string; onDone: () => void }) {
  const confirm = useAdminSetupAuthenticator();
  const [code, setCode] = useState("");
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length !== 6 || confirm.isPending) return;
        confirm.mutate({ token, code }, { onSuccess: onDone });
      }}
    >
      <h2 className="text-xl font-bold">Add Openow to your authenticator app</h2>
      <p className="text-ad-muted">
        Open Google Authenticator, Microsoft Authenticator or a similar app, and scan this code. You&apos;ll need the app every time you sign in.
      </p>
      <AuthenticatorQr url={url} />
      <p className="text-sm text-ad-muted">
        Can&apos;t scan? Type this key into the app: <code className="font-mono font-semibold break-all text-ad-ink">{secret}</code>
      </p>
      <OtpInput label="Code from the app" value={code} onChange={setCode} />
      {confirm.isError && (
        <p role="alert" className="text-ad-red">
          {problem(confirm.error)}
        </p>
      )}
      <Button type="submit" disabled={code.length !== 6 || confirm.isPending}>
        Confirm
      </Button>
    </form>
  );
}

function PasswordStep({ token, onDone }: { token: string; onDone: (codes: string[]) => void }) {
  const setup = useAdminSetup();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const hint = strength(password);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (password.length < 12) return;
        if (password !== again) {
          setMismatch(true);
          return;
        }
        setMismatch(false);
        setup.mutate({ token, password }, { onSuccess: (answer) => onDone(answer.recovery_codes) });
      }}
    >
      <h2 className="text-xl font-bold">Choose your password</h2>
      <Field label="New password" hint={hint ?? "At least 12 characters. A few words works well."}>
        <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Field label="New password again" error={mismatch ? "The two passwords don't match." : undefined}>
        <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
      </Field>
      {setup.isError && (
        <p role="alert" className="text-ad-red">
          {problem(setup.error)}
        </p>
      )}
      <Button type="submit" disabled={setup.isPending} busy={setup.isPending}>
        Set password
      </Button>
    </form>
  );
}

export function AdminSetup() {
  const token = useSearchParams().get("token") ?? "";
  const start = useAdminSetupStart(token);
  const router = useRouter();
  const client = useQueryClient();
  const [appDone, setAppDone] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const info = start.data;
  const step = codes ? 3 : appDone || info?.step === "password" ? 2 : 1;
  return (
    <main id="content" className="grid min-h-screen place-items-center px-4 py-10">
      <div className="grid w-full max-w-[26rem] gap-6">
        <div className="grid gap-2">
          <p className="text-lg font-bold text-ad-green">Openow admin</p>
          <h1 className="text-[30px] leading-tight font-bold">{info ? `Welcome, ${info.name || "new admin"}` : "Set up your admin account"}</h1>
          {info && (
            <p className="text-ad-muted">
              You&apos;re joining Openow admin as <strong className="text-ad-ink">{info.role_label}</strong>.
            </p>
          )}
        </div>
        {!token ? (
          <p role="alert" className="rounded-lg bg-ad-amber-soft p-3 text-ad-amber-ink">
            This setup link is incomplete. Open the link from your text message again.
          </p>
        ) : start.isPending ? (
          <p className="text-ad-muted">Checking your link…</p>
        ) : start.isError ? (
          <p role="alert" className="rounded-lg bg-ad-amber-soft p-3 text-ad-amber-ink">
            {problem(start.error)}
          </p>
        ) : (
          <>
            <p className="text-sm font-semibold text-ad-muted">Step {step} of 3</p>
            {step === 1 && info?.secret && info.otpauth_url ? (
              <AppStep token={token} secret={info.secret} url={info.otpauth_url} onDone={() => setAppDone(true)} />
            ) : step === 2 ? (
              <PasswordStep token={token} onDone={setCodes} />
            ) : codes ? (
              <div className="grid gap-3">
                <h2 className="text-xl font-bold">Save your recovery codes</h2>
                <p className="text-ad-muted">If you lose your phone, each code lets you sign in once. They are shown only now.</p>
                <RecoveryCodesPanel
                  codes={codes}
                  onDone={async () => {
                    // They're signed in now: load who they are, then the desk.
                    await client.invalidateQueries({ queryKey: ["me"] });
                    router.push("/admin");
                  }}
                />
              </div>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
