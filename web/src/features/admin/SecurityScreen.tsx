"use client";

/**
 * A2 Security: recovery codes left (new ones need the current authenticator
 * code), setting up a new authenticator app, and the recent sign-ins. A lost
 * everything is `manage.py reset_admin_mfa` (decision record 0001).
 * UI3-10: one page header and three status cards: codes left out of 10
 * (with a meter), whether the authenticator is on, and recent sign-ins.
 */
import { KeyRound, LogIn, Smartphone } from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  useAdminSecurity,
  useConfirmNewAuthenticator,
  useRegenerateCodes,
  useStartNewAuthenticator,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { PageHeader } from "./ui/PageHeader";

import { AuthenticatorQr } from "./AuthenticatorQr";
import { RecoveryCodes } from "./RecoveryCodes";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Recovery codes made at a time. */
const ALL_CODES = 10;

function Panel({
  id,
  title,
  icon,
  status,
  className,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  status?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("grid content-start gap-4 rounded-card border border-line bg-surface p-5 xl:p-6", className)}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2.5 text-heading">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-control bg-brand-soft text-brand-strong">
            {icon}
          </span>
          {title}
        </h2>
        {status}
      </div>
      {children}
    </section>
  );
}

function CodeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
      />
    </Field>
  );
}

function NewCodes() {
  const regenerate = useRegenerateCodes();
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <RecoveryCodes codes={codes} onDone={() => setCodes(null)} doneLabel="Done" />;
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        regenerate.mutate(code, {
          onSuccess: (body) => {
            setCodes(body.recovery_codes);
            setCode("");
          },
        });
      }}
    >
      <CodeField label="Current authenticator code (new codes)" value={code} onChange={setCode} />
      {regenerate.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(regenerate.error, "That code did not work.")}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={regenerate.isPending}>
        Make new recovery codes
      </Button>
      <p className="text-xs text-muted">Your old codes stop working.</p>
    </form>
  );
}

function NewAuthenticator() {
  const start = useStartNewAuthenticator();
  const confirm = useConfirmNewAuthenticator();
  const [code, setCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [done, setDone] = useState(false);

  if (done) return <p className="text-sm font-bold text-brand">The new authenticator app is set up.</p>;
  if (start.data) {
    return (
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          confirm.mutate(newCode, { onSuccess: () => setDone(true) });
        }}
      >
        <AuthenticatorQr url={start.data.otpauth_url} />
        <p className="font-mono break-all">{start.data.secret}</p>
        <CodeField label="Code from the new app" value={newCode} onChange={setNewCode} />
        {confirm.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(confirm.error, "That code did not work.")}
          </p>
        )}
        <Button type="submit" disabled={confirm.isPending}>
          Use the new app
        </Button>
      </form>
    );
  }
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        start.mutate(code);
      }}
    >
      <CodeField label="Current authenticator code (new app)" value={code} onChange={setCode} />
      {start.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(start.error, "That code did not work.")}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={start.isPending}>
        Set up a new authenticator app
      </Button>
    </form>
  );
}

export function SecurityScreen() {
  const security = useAdminSecurity();
  if (security.isPending) return <LoadingState skeleton />;
  if (security.isError) {
    return (
      <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />
    );
  }
  const data = security.data;
  const low = data.recovery_codes_left <= 3;

  return (
    <div className="grid gap-6">
      <PageHeader title="Security" description="Your recovery codes, your authenticator app and the last times you signed in." />
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <Panel
          id="recovery-codes"
          title="Recovery codes"
          icon={<KeyRound className="size-5" />}
          status={
            <Badge tone={low ? "warning" : "good"} dot>
              {low ? "Running low" : "Enough left"}
            </Badge>
          }
        >
          <div className="grid gap-2">
            <p className="flex items-baseline gap-2">
              <span className="text-title tabular-nums">
                {data.recovery_codes_left} of {ALL_CODES}
              </span>
              <span className="text-muted">left</span>
            </p>
            <svg aria-hidden="true" className="h-2 w-full">
              <rect width="100%" height="100%" rx="4" className="fill-canvas" />
              <rect
                width={`${Math.min(100, (data.recovery_codes_left / ALL_CODES) * 100)}%`}
                height="100%"
                rx="4"
                className={low ? "fill-warning" : "fill-brand"}
              />
            </svg>
            <p className={low ? "rounded-control bg-warning-soft p-2 text-sm text-warning" : "text-sm text-muted"}>
              {data.recovery_codes_left} recovery codes left.
              {low && " Make new ones soon."}
            </p>
          </div>
          <NewCodes />
        </Panel>
        <Panel
          id="authenticator"
          title="Authenticator app"
          icon={<Smartphone className="size-5" />}
          status={
            <Badge tone={data.authenticator_since ? "good" : "warning"} dot>
              {data.authenticator_since ? "On" : "Not set up"}
            </Badge>
          }
        >
          <p className="text-sm text-muted">
            {data.authenticator_since ? `Set up ${when(data.authenticator_since)}.` : "Not set up yet."} Lost every
            device and code? Ask the tech lead to run reset_admin_mfa.
          </p>
          <NewAuthenticator />
        </Panel>
        <Panel id="sign-ins" title="Recent sign-ins" icon={<LogIn className="size-5" />} className="xl:col-span-2">
          {data.recent_sign_ins.length === 0 ? (
            <p className="text-sm text-muted">No sign-ins yet.</p>
          ) : (
            <ul aria-label="Recent sign-ins" className="divide-y divide-line border-t border-line text-sm">
              {data.recent_sign_ins.map((entry) => (
                <li key={entry.when} className="flex items-center justify-between gap-3 py-3">
                  <span className="tabular-nums">{when(entry.when)}</span>
                  <Badge tone={entry.how === "recovery" ? "warning" : "neutral"} dot>
                    {entry.how === "recovery" ? "Recovery code" : "Authenticator code"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
