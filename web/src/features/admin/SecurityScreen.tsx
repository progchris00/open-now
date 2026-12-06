"use client";

/**
 * A2 Security: recovery codes left (new ones need the current authenticator
 * code), setting up a new authenticator app, and the recent sign-ins. A lost
 * everything is `manage.py reset_admin_mfa` (decision record 0001).
 */
import { useState } from "react";

import {
  useAdminSecurity,
  useConfirmNewAuthenticator,
  useRegenerateCodes,
  useStartNewAuthenticator,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";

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
  if (security.isPending) return <LoadingState />;
  if (security.isError) {
    return (
      <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />
    );
  }
  const data = security.data;
  const low = data.recovery_codes_left <= 3;

  return (
    <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
      <h1 className="text-2xl font-bold xl:col-span-2">Security</h1>
      <Card className="grid gap-3">
        <h2 className="font-bold">Recovery codes</h2>
        <p className={low ? "rounded-control bg-warning-soft p-2 text-warning" : "text-muted"}>
          {data.recovery_codes_left} recovery codes left.
          {low && " Make new ones soon."}
        </p>
        <NewCodes />
      </Card>
      <Card className="grid gap-3">
        <h2 className="font-bold">Authenticator app</h2>
        <p className="text-sm text-muted">
          {data.authenticator_since
            ? `Set up ${when(data.authenticator_since)}.`
            : "Not set up yet."}{" "}
          Lost every device and code? Ask the tech lead to run reset_admin_mfa.
        </p>
        <NewAuthenticator />
      </Card>
      <Card className="grid gap-2 xl:col-span-2">
        <h2 className="font-bold">Recent sign-ins</h2>
        {data.recent_sign_ins.length === 0 ? (
          <p className="text-sm text-muted">No sign-ins yet.</p>
        ) : (
          <ul className="grid gap-1 text-sm">
            {data.recent_sign_ins.map((entry) => (
              <li key={entry.when}>
                {when(entry.when)} · {entry.how === "recovery" ? "recovery code" : "authenticator app"}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
