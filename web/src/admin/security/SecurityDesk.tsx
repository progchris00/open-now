"use client";

/**
 * UI4-11 Security: recovery codes left (new ones need the current
 * authenticator code and replace every old code), moving to a new
 * authenticator app, and the recent sign-ins. Losing everything is
 * `manage.py reset_admin_mfa` (decision record 0001).
 */
import { AlertTriangle, Check } from "lucide-react";
import { useState } from "react";

import {
  type AdminSecurity,
  useAdminAlerts,
  useAdminSessions,
  useAdminRoles, useAdminTeam,
  useSetAdminAccess,
  useOwnerReset,
  useSetAdminAlerts,
  useChangePassword,
  useEndOtherSessions,
  useEndSession,
  useSignInHistory,
  useAdminSecurity, useConfirmNewAuthenticator, useRegenerateCodes, useStartNewAuthenticator } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { OtpInput } from "../ui/otp";
import { formatPhone } from "../ui/phone";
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

type Tab = "overview" | "two-step" | "sessions" | "password" | "history" | "alerts" | "team";

function Checklist({ data, go }: { data: AdminSecurity; go: (tab: Tab) => void }) {
  const sessions = useAdminSessions();
  const devices = sessions.data?.length ?? 0;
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
    {
      ok: true,
      title: sessions.data ? `Signed in on ${devices} ${devices === 1 ? "device" : "devices"}` : "Checking your devices…",
      detail: "Sign out any you don't use any more.",
      action: devices > 1 ? { label: "See devices", tab: "sessions" as Tab } : null,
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

function Sessions() {
  const sessions = useAdminSessions();
  const end = useEndSession();
  const endOthers = useEndOtherSessions();
  const confirm = useAdminConfirm();
  const toast = useToast();
  if (sessions.isPending) return <Skeleton label="Loading your devices" lines={3} />;
  if (sessions.isError) return <ErrorState message="Your devices could not be loaded." onRetry={() => void sessions.refetch()} />;
  const others = sessions.data.filter((s) => !s.current).length;
  return (
    <section aria-labelledby="sessions" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sessions" className="text-[19px] font-bold">
          Signed-in devices
        </h2>
        {others > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              const answer = await confirm({
                title: "Sign out everywhere else?",
                body: `${others} other ${others === 1 ? "device is" : "devices are"} signed out. This one stays signed in.`,
                confirmLabel: "Sign out the others",
                danger: true,
              });
              if (answer.ok) endOthers.mutate(undefined, { onSuccess: () => toast("Other devices signed out.") });
            }}
          >
            Sign out everywhere else
          </Button>
        )}
      </div>
      <ul aria-label="Signed-in devices" className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
        {sessions.data.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="grid min-w-0 flex-1 basis-56">
              <span className="flex items-center gap-2 font-semibold">
                {s.device}
                {s.current && <Badge tone="green">This device</Badge>}
              </span>
              <span className="ad-num text-sm text-ad-muted">
                {s.ip} · signed in {when(s.started)} · last active {when(s.last_seen)}
              </span>
            </span>
            {!s.current && (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Sign out ${s.device}`}
                onClick={async () => {
                  const answer = await confirm({ title: `Sign out ${s.device}?`, confirmLabel: "Sign out", danger: true });
                  if (answer.ok) end.mutate(s.id, { onSuccess: () => toast(`${s.device} signed out.`) });
                }}
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function strength(password: string): string | null {
  if (!password) return null;
  if (password.length < 12) return "Too short: use at least 12 characters.";
  return password.length >= 16 || /\s/.test(password) ? "Strong." : "Good. Longer is stronger: try a few words.";
}

function PasswordForm() {
  const change = useChangePassword();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const hint = strength(next);
  const mismatch = again.length > 0 && again !== next;
  const ready = current.length > 0 && next.length >= 12 && again === next && code.length === 6;
  return (
    <form
      aria-label="Change password"
      className="grid max-w-md gap-4 rounded-xl border border-ad-line bg-ad-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        setProblem(null);
        change.mutate(
          { current, new: next, code },
          {
            onSuccess: () => {
              toast("Password changed. Your other devices were signed out.");
              setCurrent("");
              setNext("");
              setAgain("");
              setCode("");
            },
            onError: (error) => setProblem(errorMessage(error, "The password could not be changed.")),
          },
        );
      }}
    >
      <h2 className="text-[19px] font-bold">Change password</h2>
      <Field label="Current password">
        <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" hint={hint ?? "At least 12 characters. A few words is easy to remember."}>
        <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="New password again" error={mismatch ? "The two new passwords are different." : null}>
        <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      <CodeField label="Authenticator code" value={code} onChange={setCode} />
      {problem && (
        <p role="alert" className="text-sm text-ad-red">
          {problem}
        </p>
      )}
      <Button type="submit" disabled={!ready || change.isPending}>
        Change password
      </Button>
      <p className="text-sm text-ad-muted">Your other devices are signed out. This one stays signed in.</p>
    </form>
  );
}

function History() {
  const [failed, setFailed] = useState(false);
  const history = useSignInHistory(failed);
  return (
    <section aria-labelledby="sign-ins" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sign-ins" className="text-[19px] font-bold">
          Sign-in history
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={failed} onChange={(e) => setFailed(e.target.checked)} className="size-4 accent-[var(--ad-green)]" />
          Only failed sign-ins
        </label>
      </div>
      {history.isPending && <Skeleton label="Loading the history" lines={4} />}
      {history.isError && <ErrorState message="The history could not be loaded." onRetry={() => void history.refetch()} />}
      {history.data &&
        (history.data.length === 0 ? (
          <p className="text-ad-muted">{failed ? "No failed sign-ins." : "No sign-ins yet."}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ad-line bg-ad-surface">
            <table aria-label="Sign-in history" className="w-full text-left text-[15px]">
              <thead className="bg-ad-raised text-sm text-ad-muted">
                <tr>
                  <th scope="col" className="px-4 py-2">When</th>
                  <th scope="col" className="px-4 py-2">Result</th>
                  <th scope="col" className="px-4 py-2">Device</th>
                  <th scope="col" className="px-4 py-2">IP</th>
                </tr>
              </thead>
              <tbody>
                {history.data.map((row, i) => (
                  <tr key={`${row.when}-${i}`} className="border-t border-ad-line">
                    <td className="ad-num px-4 py-2.5 whitespace-nowrap">{when(row.when)}</td>
                    <td className={cn("px-4 py-2.5", row.ok ? "text-ad-green" : "font-semibold text-ad-red")}>
                      {row.ok ? "Signed in" : row.reason || "Failed"}
                    </td>
                    <td className="px-4 py-2.5">{row.device}</td>
                    <td className="ad-num px-4 py-2.5 text-ad-muted">{row.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      <p className="text-sm text-ad-muted">Failed tries you didn&apos;t make? Change your password and sign out your other devices.</p>
    </section>
  );
}

function Alerts() {
  const alerts = useAdminAlerts();
  const save = useSetAdminAlerts();
  const toast = useToast();
  if (alerts.isPending) return <Skeleton label="Loading alerts" lines={2} />;
  if (alerts.isError) return <ErrorState message="Alerts could not be loaded." onRetry={() => void alerts.refetch()} />;
  const value = alerts.data;
  const items: { key: keyof typeof value; title: string; detail: string }[] = [
    { key: "new_device", title: "New device signs in", detail: "A text when your account signs in on a browser or phone it hasn't used before." },
    { key: "failed_tries", title: "Repeated failed sign-ins", detail: "A text after 5 failed tries within 15 minutes." },
  ];
  return (
    <section aria-labelledby="alerts" className="grid gap-3">
      <h2 id="alerts" className="text-[19px] font-bold">
        Security texts
      </h2>
      <ul className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
        {items.map((item) => (
          <li key={item.key} className="px-4 py-3">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                role="switch"
                aria-checked={value[item.key]}
                checked={value[item.key]}
                disabled={save.isPending}
                onChange={(e) =>
                  save.mutate({ ...value, [item.key]: e.target.checked }, { onSuccess: () => toast("Alerts saved.") })
                }
                className="mt-1 size-5 accent-ad-green"
              />
              <span className="grid">
                <span className="font-semibold">{item.title}</span>
                <span className="text-sm text-ad-muted">{item.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ad-muted">If your sign-in number changes, the old number always gets a text. That can&apos;t be turned off.</p>
    </section>
  );
}

function OwnerReset({ id, who, onClose }: { id: number; who: string; onClose: () => void }) {
  const reset = useOwnerReset();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const ready = reason.trim().length >= 3 && typed === "RESET" && code.length === 6;
  return (
    <Drawer title="Reset authenticator" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          reset.mutate(
            { id, reason: reason.trim(), confirm: typed, code },
            {
              onSuccess: () => {
                toast(`${who}'s authenticator was reset. They were texted.`);
                onClose();
              },
            },
          );
        }}
      >
        <p className="text-ad-muted">
          {who}&apos;s authenticator app and recovery codes stop working, and they are signed out everywhere. Next time they sign in with
          their password, they set up a new app. Check it is really them first (call them).
        </p>
        <Field label="Reason">
          <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Field label="Type RESET to confirm">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <CodeField label="Your authenticator code" value={code} onChange={setCode} />
        {reset.isError && (
          <p role="alert" className="text-sm text-ad-red">
            {errorMessage(reset.error, "The reset did not work.")}
          </p>
        )}
        <Button type="submit" variant="danger" disabled={!ready || reset.isPending}>
          Reset authenticator
        </Button>
      </form>
    </Drawer>
  );
}

/** UI31-7 / UI33-1: a Full admin changes another admin's role (never their own). The roles and
 * what each may do come from the server, so this list never drifts. */
function RoleCell({ member, canChange }: { member: { id: number; name: string; mobile: string; admin_access: string; you: boolean }; canChange: boolean }) {
  const set = useSetAdminAccess();
  const roles = useAdminRoles();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const who = member.name || formatPhone(member.mobile);
  const labelOf = (key: string) => roles.data?.find((r) => r.key === key)?.label ?? key;
  if (!canChange || member.you || !roles.data)
    return <Badge tone={member.admin_access === "full" ? "green" : "neutral"}>{labelOf(member.admin_access)}</Badge>;
  return (
    <span className="grid gap-1">
      <Select
        aria-label={`Role for ${who}`}
        value={member.admin_access}
        disabled={set.isPending}
        onChange={async (event) => {
          const role = roles.data.find((r) => r.key === event.target.value);
          if (!role) return;
          const answer = await confirm({
            title: `Change ${who} to ${role.label}?`,
            body: `${role.summary} They can see every page either way.`,
            confirmLabel: "Change role",
            change: { before: labelOf(member.admin_access), after: role.label },
          });
          if (!answer.ok) return;
          set.mutate({ id: member.id, access: role.key }, { onSuccess: () => toast(`${who} is now ${role.label}`) });
        }}
        className="min-h-9"
      >
        {roles.data.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </Select>
      {set.isError && <span className="text-sm text-ad-red">{errorMessage(set.error, "The role could not be changed.")}</span>}
    </span>
  );
}

function Team() {
  const [everyone, setEveryone] = useState(false);
  const team = useAdminTeam(everyone);
  const [resetting, setResetting] = useState<{ id: number; who: string } | null>(null);
  if (team.isPending) return <Skeleton label="Loading the admin team" lines={3} />;
  if (team.isError) return <ErrorState message="The admin team could not be loaded." onRetry={() => void team.refetch()} />;
  const iOwn = team.data.some((m) => m.you && m.is_owner);
  const iAmFull = team.data.some((m) => m.you && m.admin_access === "full");
  return (
    <section aria-labelledby="team" className="grid gap-3">
      <h2 id="team" className="text-[19px] font-bold">
        Admin team
      </h2>
      <div className="overflow-x-auto rounded-xl border border-ad-line bg-ad-surface">
        <table aria-label="Admin team" className="w-full text-left text-[15px]">
          <thead className="bg-ad-raised text-sm text-ad-muted">
            <tr>
              <th scope="col" className="px-4 py-2">Name</th>
              <th scope="col" className="px-4 py-2">Mobile</th>
              <th scope="col" className="px-4 py-2">Role</th>
              <th scope="col" className="px-4 py-2">Authenticator</th>
              <th scope="col" className="px-4 py-2">Last sign-in</th>
              {iOwn && (
                <th scope="col" className="px-4 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {team.data.map((m) => (
              <tr key={m.mobile} className="border-t border-ad-line">
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2">
                    {m.name || <span className="text-ad-muted">No name yet</span>}
                    {m.you && <Badge tone="green">You</Badge>}
                    {m.is_owner && <Badge>Owner</Badge>}
                    {m.status !== "active" && <Badge tone="neutral">Switched off</Badge>}
                  </span>
                </td>
                <td className="ad-num px-4 py-2.5 whitespace-nowrap">{formatPhone(m.mobile)}</td>
                <td className="px-4 py-2.5">
                  <RoleCell member={m} canChange={iAmFull} />
                </td>
                <td className="px-4 py-2.5">
                  {m.authenticator_on ? <Badge tone="green">On</Badge> : <Badge tone="amber">Not set up</Badge>}
                </td>
                <td className="ad-num px-4 py-2.5 whitespace-nowrap">{m.last_sign_in ? when(m.last_sign_in) : "Never"}</td>
                {iOwn && (
                  <td className="px-4 py-2.5 text-right">
                    {!m.you && (
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Reset authenticator for ${formatPhone(m.mobile)}`}
                        onClick={() => setResetting({ id: m.id, who: m.name || formatPhone(m.mobile) })}
                      >
                        Reset
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className="flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" checked={everyone} onChange={(event) => setEveryone(event.target.checked)} className="size-4 accent-ad-green" />
        Show switched-off admins
      </label>
      <p className="text-sm text-ad-muted">
        {iOwn
          ? "As an owner you can reset another admin's authenticator. It needs a reason, RESET typed and your own code."
          : "Someone lost their authenticator and every recovery code? An owner can reset it here, or the tech lead with reset_admin_mfa."}
      </p>
      {resetting && <OwnerReset id={resetting.id} who={resetting.who} onClose={() => setResetting(null)} />}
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
          { value: "sessions", label: "Sessions" },
          { value: "password", label: "Password" },
          { value: "history", label: "Sign-in history" },
          { value: "alerts", label: "Alerts" },
          { value: "team", label: "Admin team" },
        ]}
      />
      {security.isPending && <Skeleton label="Loading security" lines={6} />}
      {security.isError && <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />}
      {security.data &&
        (tab === "overview" ? (
          <Checklist data={security.data} go={setTab} />
        ) : tab === "two-step" ? (
          <TwoStep data={security.data} />
        ) : tab === "sessions" ? (
          <Sessions />
        ) : tab === "password" ? (
          <PasswordForm />
        ) : tab === "history" ? (
          <History />
        ) : tab === "alerts" ? (
          <Alerts />
        ) : (
          <Team />
        ))}
    </div>
  );
}
