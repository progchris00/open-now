"use client";

/**
 * UI4-11 Security: recovery codes left (new ones need the current
 * authenticator code and replace every old code), moving to a new
 * authenticator app, and the recent sign-ins. Losing everything is
 * `manage.py reset_admin_mfa` (decision record 0001).
 */
import { AlertTriangle, Check } from "lucide-react";
import { useState } from "react";

import { type AdminSecurity, useAdminSecurity, useConfirmNewAuthenticator, useRegenerateCodes, useStartNewAuthenticator } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { OtpInput } from "../ui/otp";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { Tabs } from "../ui/tabs";
import { RecoveryCodesPanel } from "./RecoveryCodesPanel";

export const ALL_CODES = 10;
export const LOW = 3;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

function CodeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <OtpInput label={label} value={value} onChange={onChange} />;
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

type Tab = "overview" | "two-step" | "history";

function Checklist({ data, go }: { data: AdminSecurity; go: (tab: Tab) => void }) {
  const low = data.recovery_codes_left <= LOW;
  const last = data.recent_sign_ins[0];
  const items = [
    {
      ok: Boolean(data.authenticator_since),
      title: data.authenticator_since ? "Authenticator app is on" : "Set up an authenticator app",
      detail: data.authenticator_since ? `Since ${when(data.authenticator_since)}.` : "Signing in needs it.",
      action: data.authenticator_since ? null : { label: "Set it up", tab: "two-step" as Tab },
    },
    {
      ok: !low,
      title: low ? `Only ${data.recovery_codes_left} recovery codes left` : `${data.recovery_codes_left} recovery codes left`,
      detail: low ? "Make new ones before you run out." : "Keep them somewhere safe, away from your phone.",
      action: low ? { label: "Make new codes", tab: "two-step" as Tab } : null,
    },
    {
      ok: true,
      title: last ? `Last sign-in ${when(last.when)}` : "No sign-ins yet",
      detail: "Don't recognise one? Make new recovery codes and set up a new app.",
      action: null,
    },
  ];
  return (
    <section aria-labelledby="overview" className="grid gap-3">
      <h2 id="overview" className="text-[19px] font-bold">
        Overview
      </h2>
      <ul aria-label="Security checklist" className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
        {items.map((item) => (
          <li key={item.title} data-state={item.ok ? "ok" : "todo"} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span
              aria-hidden="true"
              className={cn(
                "grid size-8 shrink-0 place-content-center rounded-full",
                item.ok ? "bg-ad-green-soft text-ad-green" : "bg-ad-amber-soft text-ad-amber-ink",
              )}
            >
              {item.ok ? <Check className="size-4" /> : <AlertTriangle className="size-4" />}
            </span>
            <span className="grid min-w-0 flex-1 basis-56">
              <span className="font-semibold">{item.title}</span>
              <span className="text-sm text-ad-muted">{item.detail}</span>
            </span>
            {item.action && (
              <Button variant="secondary" size="sm" onClick={() => go(item.action!.tab)}>
                {item.action.label}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function TwoStep({ data }: { data: AdminSecurity }) {
  const low = data.recovery_codes_left <= LOW;
  return (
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
          {data.authenticator_since ? `Set up ${when(data.authenticator_since)}.` : "Not set up yet."} Lost every device and code?
          Ask the tech lead to run reset_admin_mfa.
        </p>
        <NewAuthenticator />
      </section>
    </div>
  );
}

function History({ data }: { data: AdminSecurity }) {
  return (
    <section aria-labelledby="sign-ins" className="grid gap-3">
      <h2 id="sign-ins" className="text-[19px] font-bold">
        Sign-in history
      </h2>
      {data.recent_sign_ins.length === 0 ? (
        <p className="text-ad-muted">No sign-ins yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ad-line bg-ad-surface">
          <table aria-label="Sign-in history" className="w-full text-left text-[15px]">
            <thead className="bg-ad-raised text-sm text-ad-muted">
              <tr>
                <th scope="col" className="px-4 py-2">When</th>
                <th scope="col" className="px-4 py-2">Second step</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_sign_ins.map((entry) => (
                <tr key={entry.when} className="border-t border-ad-line">
                  <td className="ad-num px-4 py-2.5">{when(entry.when)}</td>
                  <td className="px-4 py-2.5">
                    {entry.how === "recovery" ? <Badge tone="amber">Recovery code</Badge> : <Badge>Authenticator code</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm text-ad-muted">A sign-in you don&apos;t recognise? Make new recovery codes and set up a new app now.</p>
    </section>
  );
}

/** UI8-6 Security, organised: an overview checklist, two-step sign-in, and the history. */
export function SecurityDesk({ initialTab = "overview" }: { initialTab?: Tab }) {
  const security = useAdminSecurity();
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <div className="grid gap-6">
      <PageHeader title="Security" description="How your admin account is protected, and what to do next." />
      <Tabs
        label="Security"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "two-step", label: "Two-step sign-in" },
          { value: "history", label: "Sign-in history" },
        ]}
      />
      {security.isPending && <Skeleton label="Loading security" lines={6} />}
      {security.isError && <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />}
      {security.data &&
        (tab === "overview" ? (
          <Checklist data={security.data} go={setTab} />
        ) : tab === "two-step" ? (
          <TwoStep data={security.data} />
        ) : (
          <History data={security.data} />
        ))}
    </div>
  );
}
