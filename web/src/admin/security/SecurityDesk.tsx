"use client";

/**
 * UI4-11 Security: recovery codes left (new ones need the current
 * authenticator code and replace every old code), moving to a new
 * authenticator app, and the recent sign-ins. Losing everything is
 * `manage.py reset_admin_mfa` (decision record 0001).
 */
import { useState } from "react";

import { useAdminSecurity, useConfirmNewAuthenticator, useRegenerateCodes, useStartNewAuthenticator } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Field, Input } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { RecoveryCodesPanel } from "./RecoveryCodesPanel";

export const ALL_CODES = 10;
export const LOW = 3;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

function CodeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        className="ad-num w-40 text-lg tracking-[0.3em]"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      />
    </Field>
  );
}

function NewCodes({ left }: { left: number }) {
  const regenerate = useRegenerateCodes();
  const confirm = useAdminConfirm();
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <RecoveryCodesPanel codes={codes} onDone={() => setCodes(null)} doneLabel="Done" />;
  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (regenerate.isPending || code.length !== 6) return;
        const answer = await confirm({
          title: "Make 10 new recovery codes?",
          body: `Your ${left} old ${left === 1 ? "code stops" : "codes stop"} working right away.`,
          confirmLabel: "Make new codes",
          change: { before: `${left} old codes`, after: "10 new codes" },
        });
        if (!answer.ok) return;
        regenerate.mutate(code, {
          onSuccess: (body) => {
            setCodes(body.recovery_codes);
            setCode("");
          },
        });
      }}
    >
      <CodeField label="Current authenticator code" value={code} onChange={setCode} />
      {regenerate.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(regenerate.error, "That code didn't work. Codes change every 30 seconds.")}
        </p>
      )}
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={regenerate.isPending || code.length !== 6}>
        Make new recovery codes
      </Button>
    </form>
  );
}

function NewAuthenticator() {
  const start = useStartNewAuthenticator();
  const finish = useConfirmNewAuthenticator();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [newCode, setNewCode] = useState("");
  if (finish.isSuccess) return <p className="font-semibold text-ad-green">The new authenticator app is on. The old one no longer works.</p>;
  if (start.data) {
    return (
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (finish.isPending || newCode.length !== 6) return;
          finish.mutate(newCode, { onSuccess: () => toast("New authenticator app set up") });
        }}
      >
        <ol className="grid list-decimal gap-1 pl-5">
          <li>Scan this with the new app, or type the key.</li>
          <li>Type the code the new app shows.</li>
        </ol>
        <AuthenticatorQr url={start.data.otpauth_url} />
        <p className="ad-num font-semibold tracking-wider break-all">{start.data.secret}</p>
        <CodeField label="Code from the new app" value={newCode} onChange={setNewCode} />
        {finish.isError && (
          <p role="alert" className="text-ad-red">
            {errorMessage(finish.error, "That code didn't work. Check the new app's clock.")}
          </p>
        )}
        <Button type="submit" className="justify-self-start" disabled={finish.isPending || newCode.length !== 6}>
          Switch to the new app
        </Button>
      </form>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (start.isPending || code.length !== 6) return;
        start.mutate(code);
      }}
    >
      <CodeField label="Code from your current app" value={code} onChange={setCode} />
      {start.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(start.error, "That code didn't work. Codes change every 30 seconds.")}
        </p>
      )}
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={start.isPending || code.length !== 6}>
        Set up a new authenticator app
      </Button>
    </form>
  );
}

export function SecurityDesk() {
  const security = useAdminSecurity();
  if (security.isPending) return <Skeleton label="Loading security" lines={6} />;
  if (security.isError) return <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />;
  const data = security.data;
  const low = data.recovery_codes_left <= LOW;
  return (
    <div className="grid gap-8">
      <header className="grid gap-1">
        <h1 className="text-[30px] leading-tight font-bold">Security</h1>
        <p className="text-ad-muted">Your recovery codes, your authenticator app and the last times you signed in.</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="codes" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-5">
          <div className="flex items-start justify-between gap-2">
            <h2 id="codes" className="text-[19px] font-bold">
              Recovery codes
            </h2>
            <Badge tone={low ? "amber" : "green"}>{low ? "Running low" : "Enough left"}</Badge>
          </div>
          <p className="text-[17px]">
            <strong className="ad-num">{data.recovery_codes_left}</strong> of {ALL_CODES} left.
            {low && <span className="text-ad-amber-ink"> Make new ones soon.</span>}
          </p>
          <NewCodes left={data.recovery_codes_left} />
        </section>
        <section aria-labelledby="app" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-5">
          <div className="flex items-start justify-between gap-2">
            <h2 id="app" className="text-[19px] font-bold">
              Authenticator app
            </h2>
            <Badge tone={data.authenticator_since ? "green" : "amber"}>{data.authenticator_since ? "On" : "Not set up"}</Badge>
          </div>
          <p className="text-ad-muted">
            {data.authenticator_since ? `Set up ${when(data.authenticator_since)}.` : "Not set up yet."} Lost every device and
            code? Ask the tech lead to run reset_admin_mfa.
          </p>
          <NewAuthenticator />
        </section>
        <section aria-labelledby="sign-ins" className="grid gap-3 lg:col-span-2">
          <h2 id="sign-ins" className="text-[19px] font-bold">
            Recent sign-ins
          </h2>
          {data.recent_sign_ins.length === 0 ? (
            <p className="text-ad-muted">No sign-ins yet.</p>
          ) : (
            <ul aria-label="Recent sign-ins" className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
              {data.recent_sign_ins.map((entry) => (
                <li key={entry.when} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="ad-num">{when(entry.when)}</span>
                  {entry.how === "recovery" ? <Badge tone="amber">Recovery code</Badge> : <Badge>Authenticator code</Badge>}
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-ad-muted">A sign-in you don&apos;t recognise? Make new recovery codes and set up a new app now.</p>
        </section>
      </div>
    </div>
  );
}
