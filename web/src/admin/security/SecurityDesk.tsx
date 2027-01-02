"use client";

/**
 * UI4-11 Security: recovery codes left (new ones need the current
 * authenticator code and replace every old code), moving to a new
 * authenticator app, and the recent sign-ins. Losing everything is
 * `manage.py reset_admin_mfa` (decision record 0001).
 */
import {
  AlertTriangle,
  BellRing,
  ChevronRight,
  History as HistoryIcon,
  KeyRound,
  LockKeyhole,
  type LucideIcon,
  MonitorSmartphone,
  ShieldCheck,
  Smartphone,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";

import {
  type AdminSecurity,
  useAdminAlerts,
  useAdminSessions,
  useSetAdminAlerts,
  useChangePassword,
  useEndOtherSessions,
  useEndSession,
  useSignInHistory,
  useAdminSecurity,
  useConfirmNewAuthenticator,
  useRegenerateCodes,
  useStartNewAuthenticator,
} from "@/api/admin";
import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";
import { AuthenticatorQr } from "@/features/admin/AuthenticatorQr";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input } from "../ui/field";
import { OtpInput } from "../ui/otp";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { RecoveryCodesPanel } from "./RecoveryCodesPanel";

export const ALL_CODES = 10;
export const LOW = 3;

const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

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
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={regenerate.isPending || code.length !== 6} busy={regenerate.isPending}>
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
        <Button type="submit" className="justify-self-start" disabled={finish.isPending || newCode.length !== 6} busy={finish.isPending}>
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
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={start.isPending || code.length !== 6} busy={start.isPending}>
        Set up a new authenticator app
      </Button>
    </form>
  );
}

/** UI34-1: each row of the list opens one of these panels (?open=…). */
export type Panel = "password" | "two-step" | "codes" | "devices" | "alerts" | "history";
const PANELS: Panel[] = ["password", "two-step", "codes", "devices", "alerts", "history"];
// Old ?tab= links (UI8-6) still land in the right place.
const FROM_TAB: Record<string, Panel | null> = {
  overview: null,
  "two-step": "two-step",
  sessions: "devices",
  password: "password",
  history: "history",
  alerts: "alerts",
};
const TITLES: Record<Panel, string> = {
  password: "Password",
  "two-step": "Two-step sign-in",
  codes: "Recovery codes",
  devices: "Devices",
  alerts: "Sign-in alerts",
  history: "Sign-in history",
};

function CodesSection({ data }: { data: AdminSecurity }) {
  const low = data.recovery_codes_left <= LOW;
  return (
    <section aria-labelledby="codes" className="grid gap-4">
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
  );
}

function AppSection({ data }: { data: AdminSecurity }) {
  return (
    <section aria-labelledby="app" className="grid gap-4">
      <div className="flex items-start justify-between gap-2">
        <h2 id="app" className="text-[19px] font-bold">
          Authenticator app
        </h2>
        <Badge tone={data.authenticator_since ? "green" : "amber"}>{data.authenticator_since ? "On" : "Not set up"}</Badge>
      </div>
      <p className="text-ad-muted">
        {data.authenticator_since ? `Set up ${when(data.authenticator_since)}.` : "Not set up yet."} Lost every device and code? Ask the tech lead to run
        reset_admin_mfa.
      </p>
      <NewAuthenticator />
    </section>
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

export function strength(password: string): string | null {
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
                  <th scope="col" className="px-4 py-2">
                    When
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Result
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Device
                  </th>
                  <th scope="col" className="px-4 py-2">
                    IP
                  </th>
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
  // UI36-8: the weekly summary is for Full admins (owners get it by default).
  const full = useMe().data?.admin_access === "full";
  const toast = useToast();
  if (alerts.isPending) return <Skeleton label="Loading alerts" lines={2} />;
  if (alerts.isError) return <ErrorState message="Alerts could not be loaded." onRetry={() => void alerts.refetch()} />;
  const value = alerts.data;
  const items: { key: keyof typeof value; title: string; detail: string }[] = [
    { key: "new_device", title: "New device signs in", detail: "A text when your account signs in on a browser or phone it hasn't used before." },
    { key: "failed_tries", title: "Repeated failed sign-ins", detail: "A text after 5 failed tries within 15 minutes." },
    ...(full
      ? [
          {
            key: "weekly_summary" as const,
            title: "Weekly summary of admin changes",
            detail: "Mondays at 8 AM: admins added, role changes, switch-offs and failed sign-ins. A text only when something happened.",
          },
        ]
      : []),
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
                aria-checked={Boolean(value[item.key])}
                checked={Boolean(value[item.key])}
                disabled={save.isPending}
                onChange={(e) => save.mutate({ ...value, [item.key]: e.target.checked }, { onSuccess: () => toast("Alerts saved.") })}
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

type RowSpec = { key: Panel; icon: LucideIcon; title: string; status: string; warn?: boolean };

/** One settings row: icon, title, status line, chevron. The whole row is the button. */
function Row({ row, onOpen }: { row: RowSpec; onOpen: (key: Panel) => void }) {
  const Icon = row.icon;
  return (
    <li>
      <button
        type="button"
        data-row={row.key}
        onClick={() => onOpen(row.key)}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-ad-raised focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ad-green"
      >
        <span aria-hidden="true" className="grid size-9 shrink-0 place-content-center rounded-full bg-ad-raised text-ad-ink">
          <Icon className="size-[18px]" />
        </span>
        <span className="grid min-w-0 flex-1">
          <span className="font-semibold">{row.title}</span>
          <span className={cn("text-sm", row.warn ? "text-ad-amber-ink" : "text-ad-muted")}>{row.status}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ad-muted" />
      </button>
    </li>
  );
}

function Group({ label, rows, onOpen }: { label: string; rows: RowSpec[]; onOpen: (key: Panel) => void }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-sm font-semibold text-ad-muted">
        {label}
      </h2>
      <ul aria-label={label} className="divide-y divide-ad-line overflow-hidden rounded-xl border border-ad-line bg-ad-surface">
        {rows.map((row) => (
          <Row key={row.key} row={row} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
}

/** What needs doing, on top. Only real risks count: no authenticator, few codes. */
function SecurityCheck({ data, onOpen }: { data: AdminSecurity; onOpen: (key: Panel) => void }) {
  const todos: RowSpec[] = [];
  if (!data.authenticator_since)
    todos.push({ key: "two-step", icon: Smartphone, title: "Set up an authenticator app", status: "Signing in needs it.", warn: true });
  if (data.recovery_codes_left <= LOW)
    todos.push({
      key: "codes",
      icon: KeyRound,
      title: `Only ${data.recovery_codes_left} recovery codes left`,
      status: "Make new ones before you run out.",
      warn: true,
    });
  const fine = todos.length === 0;
  return (
    <section aria-label="Security check" className="overflow-hidden rounded-xl border border-ad-line bg-ad-surface">
      <div className="flex items-center gap-3 px-4 py-4">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-10 shrink-0 place-content-center rounded-full",
            fine ? "bg-ad-green-soft text-ad-green" : "bg-ad-amber-soft text-ad-amber-ink",
          )}
        >
          {fine ? <ShieldCheck className="size-5" /> : <AlertTriangle className="size-5" />}
        </span>
        <span className="grid">
          <span className="text-[17px] font-bold">
            {fine ? "Your account is protected" : `${todos.length} ${todos.length === 1 ? "thing" : "things"} to check`}
          </span>
          <span className="text-sm text-ad-muted">{fine ? "Authenticator on and enough recovery codes." : "Fix these to keep your admin account safe."}</span>
        </span>
      </div>
      {!fine && (
        <ul aria-label="Things to check" className="divide-y divide-ad-line border-t border-ad-line">
          {todos.map((row) => (
            <Row key={row.title} row={row} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}

function alertsWords(value: { new_device: boolean; failed_tries: boolean } | undefined): string {
  if (!value) return "Checking…";
  if (value.new_device && value.failed_tries) return "Texts for new devices and failed tries";
  if (value.new_device) return "Texts for new devices";
  if (value.failed_tries) return "Texts for failed tries";
  return "Off";
}

/**
 * UI34-1 Security: a settings-style list about your own account. A check
 * card on top, then rows grouped as sign-in and recovery, and where you're
 * signed in; each row opens a panel (?open=…). The team has its own page.
 */
export function SecurityDesk({ initialOpen }: { initialOpen?: Panel }) {
  const security = useAdminSecurity();
  const sessions = useAdminSessions();
  const alerts = useAdminAlerts();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab");
  const fromUrl = params.get("open") as Panel | null;
  const [open, setOpenState] = useState<Panel | null>(initialOpen ?? (fromUrl && PANELS.includes(fromUrl) ? fromUrl : tab ? (FROM_TAB[tab] ?? null) : null));
  useEffect(() => {
    if (tab === "team") router.replace("/admin/team");
  }, [tab, router]);
  const setOpen = (next: Panel | null) => {
    setOpenState(next);
    router.replace(next ? `${pathname}?open=${next}` : pathname, { scroll: false });
  };
  const data = security.data;
  const devices = sessions.data?.length;
  const last = data?.recent_sign_ins[0];
  const signIn: RowSpec[] = data
    ? [
        { key: "password", icon: LockKeyhole, title: "Password", status: "Change it any time. Your other devices are signed out." },
        {
          key: "two-step",
          icon: Smartphone,
          title: "Two-step sign-in",
          status: data.authenticator_since ? `Authenticator app on since ${when(data.authenticator_since)}` : "Not set up",
          warn: !data.authenticator_since,
        },
        {
          key: "codes",
          icon: KeyRound,
          title: "Recovery codes",
          status: `${data.recovery_codes_left} of ${ALL_CODES} left${data.recovery_codes_left <= LOW ? ", running low" : ""}`,
          warn: data.recovery_codes_left <= LOW,
        },
      ]
    : [];
  const where: RowSpec[] = [
    {
      key: "devices",
      icon: MonitorSmartphone,
      title: "Devices",
      status: devices === undefined ? "Checking…" : `${devices} ${devices === 1 ? "device" : "devices"}`,
    },
    { key: "alerts", icon: BellRing, title: "Sign-in alerts", status: alertsWords(alerts.data) },
    { key: "history", icon: HistoryIcon, title: "Sign-in history", status: last ? `Last: ${when(last.when)}` : "No sign-ins yet" },
  ];
  return (
    <div className="grid gap-6">
      <PageHeader title="Security" description="Your password, two-step sign-in, and where you're signed in." />
      <div className="grid w-full max-w-[760px] gap-6">
        {security.isPending && <Skeleton label="Loading security" lines={6} />}
        {security.isError && <ErrorState message="Security could not be loaded." onRetry={() => void security.refetch()} />}
        {data && (
          <>
            <SecurityCheck data={data} onOpen={setOpen} />
            <Group label="Sign-in and recovery" rows={signIn} onOpen={setOpen} />
            <Group label="Where you're signed in" rows={where} onOpen={setOpen} />
            <section aria-labelledby="team-row" className="grid gap-2">
              <h2 id="team-row" className="text-sm font-semibold text-ad-muted">
                Team
              </h2>
              <Link
                href="/admin/team"
                className="flex min-h-14 items-center gap-3 rounded-xl border border-ad-line bg-ad-surface px-4 py-3 hover:bg-ad-raised focus-visible:outline-2 focus-visible:outline-ad-green"
              >
                <span aria-hidden="true" className="grid size-9 shrink-0 place-content-center rounded-full bg-ad-raised">
                  <UsersRound className="size-[18px]" />
                </span>
                <span className="grid min-w-0 flex-1">
                  <span className="font-semibold">Admin team</span>
                  <span className="text-sm text-ad-muted">Who has admin access and their roles</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ad-muted" />
              </Link>
            </section>
            {open && (
              <Drawer title={TITLES[open]} onClose={() => setOpen(null)}>
                {open === "password" ? (
                  <PasswordForm />
                ) : open === "two-step" ? (
                  <AppSection data={data} />
                ) : open === "codes" ? (
                  <CodesSection data={data} />
                ) : open === "devices" ? (
                  <Sessions />
                ) : open === "alerts" ? (
                  <Alerts />
                ) : (
                  <History />
                )}
              </Drawer>
            )}
          </>
        )}
      </div>
    </div>
  );
}
