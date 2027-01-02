"use client";

/**
 * UI34-1 Admin team: who has admin access and what each may change. Moved
 * out of Security, which is now only about your own account. Every admin
 * can see it; only Full admins change roles (UI31-7, UI33-1); owners reset
 * another admin's authenticator (UI10-7).
 */
import { useState } from "react";

import { UserPlus } from "lucide-react";

import {
  type AdminRoleKey,
  useAddAdmin,
  useAdminRoles,
  useAdminTeam,
  useAudit,
  useOwnerReset,
  useResendInvite,
  useSetAdminAccess,
  useSetAdminStatus,
} from "@/api/admin";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { errorMessage } from "@/api/client";

import { lineOf } from "../audit/AuditDesk";
import { phrase } from "../audit/words";

import { Can, useCan } from "../shell/useRole";
import { validMobile } from "../trust/ComplaintsDesk";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { Modal } from "../ui/modal";
import { OtpInput } from "../ui/otp";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const when = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

/** UI36-4: "Link expires in 5 hours" / "Link expired", for rows waiting for setup. */
export function linkLeft(expiresAt: string, now = Date.now()): string {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "Link expired";
  if (ms < 3_600_000) {
    const minutes = Math.max(1, Math.ceil(ms / 60_000));
    return `Link expires in ${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  const hours = Math.floor(ms / 3_600_000);
  return `Link expires in ${hours} hour${hours === 1 ? "" : "s"}`;
}

type TeamMember = NonNullable<ReturnType<typeof useAdminTeam>["data"]>[number];

/** UI36-3: one admin at a glance, with their last 10 actions. */
function Activity({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const roles = useAdminRoles();
  const audit = useAudit("", false, { who: member.id, limit: 10 });
  const role = roles.data?.find((r) => r.key === member.admin_access)?.label ?? member.admin_access;
  return (
    <Drawer title={member.name || formatPhone(member.mobile)} onClose={onClose}>
      <div className="grid gap-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">
          <dt className="text-ad-muted">Role</dt>
          <dd>{role}</dd>
          <dt className="text-ad-muted">Mobile</dt>
          <dd className="ad-num">{formatPhone(member.mobile)}</dd>
          <dt className="text-ad-muted">Status</dt>
          <dd>{member.status !== "active" ? "Switched off" : member.set_up === false ? "Waiting for setup" : "Active"}</dd>
          <dt className="text-ad-muted">Authenticator</dt>
          <dd>{member.authenticator_on ? "On" : "Not set up"}</dd>
          <dt className="text-ad-muted">Last sign-in</dt>
          <dd className="ad-num">{member.last_sign_in ? when(member.last_sign_in) : "Never"}</dd>
        </dl>
        <section className="grid gap-2">
          <h3 id="recent-actions" className="font-semibold">
            Recent actions
          </h3>
          {audit.isPending ? (
            <Skeleton label="Loading their actions" lines={4} />
          ) : audit.isError ? (
            <ErrorState message="Their actions could not be loaded." onRetry={() => void audit.refetch()} />
          ) : audit.data.length === 0 ? (
            <p className="text-ad-muted">No actions yet.</p>
          ) : (
            <ul aria-labelledby="recent-actions" aria-label="Recent actions" className="grid divide-y divide-ad-line">
              {audit.data.map((entry) => {
                const line = lineOf(entry);
                return (
                  <li key={entry.id} className="grid gap-0.5 py-2">
                    <span className="font-semibold">{phrase(entry)}</span>
                    {line && <span className="line-clamp-2 text-sm text-ad-muted">{line}</span>}
                    <span className="ad-num text-sm text-ad-muted">{when(entry.when)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href={`/admin/audit?who=${member.id}`} className="justify-self-start font-semibold text-ad-green underline underline-offset-2">
            See all in Audit log
          </Link>
        </section>
      </div>
    </Drawer>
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
          {who}&apos;s authenticator app and recovery codes stop working, and they are signed out everywhere. Next time they sign in with their password, they
          set up a new app. Check it is really them first (call them).
        </p>
        <Field label="Reason">
          <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Field label="Type RESET to confirm">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <OtpInput label="Your authenticator code" value={code} onChange={setCode} />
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
  if (!canChange || member.you || !roles.data) return <Badge tone={member.admin_access === "full" ? "green" : "neutral"}>{labelOf(member.admin_access)}</Badge>;
  return (
    <span className="grid min-w-0 gap-1 max-sm:w-full">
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
        className="min-h-9 max-sm:w-full max-sm:min-w-0"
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
  const canManage = useCan("team");
  // UI36-4: ?all=1 (from the "switched off" notification) shows switched-off admins.
  const [everyone, setEveryone] = useState(useSearchParams().get("all") === "1");
  const team = useAdminTeam(everyone);
  const [resetting, setResetting] = useState<{ id: number; who: string } | null>(null);
  const [viewing, setViewing] = useState<TeamMember | null>(null);
  if (team.isPending) return <Skeleton label="Loading the admin team" lines={3} />;
  if (team.isError) return <ErrorState message="The admin team could not be loaded." onRetry={() => void team.refetch()} />;
  const iOwn = team.data.some((m) => m.you && m.is_owner);
  const iAmFull = team.data.some((m) => m.you && m.admin_access === "full");
  const actions = iOwn || canManage;
  return (
    <section aria-label="Admin team" className="grid min-w-0 gap-3">
      {/* UI42-5: under 640 px each admin is a card of labelled lines (CSS only; still a table to screen readers). */}
      <div className="relative overflow-x-auto rounded-xl border border-ad-line bg-ad-surface">
        <table aria-label="Admin team" className="w-full text-left text-[15px] max-sm:block">
          <thead className="bg-ad-raised text-sm text-ad-muted max-sm:sr-only">
            <tr>
              <th scope="col" className="px-4 py-2">
                Name
              </th>
              <th scope="col" className="px-4 py-2">
                Mobile
              </th>
              <th scope="col" className="px-4 py-2">
                Role
              </th>
              <th scope="col" className="px-4 py-2">
                Authenticator
              </th>
              <th scope="col" className="px-4 py-2">
                Last sign-in
              </th>
              {actions && (
                <th scope="col" className="px-4 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {team.data.map((m) => (
              <tr key={m.mobile} className="border-t border-ad-line first:max-sm:border-t-0 max-sm:grid max-sm:gap-1.5 max-sm:p-3">
                <td className="px-4 py-2.5 max-sm:block max-sm:p-0">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setViewing(m)}
                      className="rounded text-left font-semibold underline-offset-2 hover:underline focus-visible:underline"
                    >
                      {m.name || <span className="font-normal text-ad-muted">No name yet</span>}
                    </button>
                    {m.you && <Badge tone="green">You</Badge>}
                    {m.is_owner && <Badge>Owner</Badge>}
                    {m.status !== "active" && <Badge tone="neutral">Switched off</Badge>}
                    {m.status === "active" && m.set_up === false && <Badge tone="amber">Waiting for setup</Badge>}
                  </span>
                  {m.status === "active" && m.set_up === false && m.link_expires_at && (
                    <span className="mt-0.5 block text-sm whitespace-nowrap text-ad-muted">{linkLeft(m.link_expires_at)}</span>
                  )}
                </td>
                <td
                  data-label="Mobile"
                  className="ad-num px-4 py-2.5 max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:items-center max-sm:justify-items-start max-sm:gap-2 max-sm:p-0 max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)] sm:whitespace-nowrap"
                >
                  {formatPhone(m.mobile)}
                </td>
                <td
                  data-label="Role"
                  className="px-4 py-2.5 max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:items-center max-sm:justify-items-start max-sm:gap-2 max-sm:p-0 max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)]"
                >
                  <RoleCell member={m} canChange={iAmFull} />
                </td>
                <td
                  data-label="Authenticator"
                  className="px-4 py-2.5 max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:items-center max-sm:justify-items-start max-sm:gap-2 max-sm:p-0 max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)]"
                >
                  {m.authenticator_on ? <Badge tone="green">On</Badge> : <Badge tone="amber">Not set up</Badge>}
                </td>
                <td
                  data-label="Last sign-in"
                  className="ad-num px-4 py-2.5 max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:items-center max-sm:justify-items-start max-sm:gap-2 max-sm:p-0 max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)] sm:whitespace-nowrap"
                >
                  {m.last_sign_in ? when(m.last_sign_in) : "Never"}
                </td>
                {actions && (
                  <td className="px-4 py-2.5 text-right max-sm:p-0 max-sm:pt-1 max-sm:text-left">
                    {!m.you && (
                      <span className="flex flex-wrap gap-2 sm:justify-end sm:whitespace-nowrap">
                        {canManage && <ManageButtons member={m} />}
                        {iOwn && (
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Reset authenticator for ${formatPhone(m.mobile)}`}
                            onClick={() => setResetting({ id: m.id, who: m.name || formatPhone(m.mobile) })}
                          >
                            Reset
                          </Button>
                        )}
                      </span>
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
      {viewing && <Activity member={viewing} onClose={() => setViewing(null)} />}
      {resetting && <OwnerReset id={resetting.id} who={resetting.who} onClose={() => setResetting(null)} />}
    </section>
  );
}

type Member = { id: number; name: string; mobile: string; status: string; set_up?: boolean };

/** UI34-2: resend the setup link (before they've set up) and switch off or on. Full only. */
function ManageButtons({ member }: { member: Member }) {
  const resend = useResendInvite();
  const status = useSetAdminStatus();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const who = member.name || formatPhone(member.mobile);
  const active = member.status === "active";
  return (
    <>
      {active && member.set_up === false && (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Resend setup link to ${who}`}
          disabled={resend.isPending}
          busy={resend.isPending}
          onClick={() =>
            resend.mutate(member.id, {
              onSuccess: () => toast(`New setup link sent to ${who}. The old one no longer works.`),
              onError: (error) => toast(errorMessage(error, "The link could not be sent.")),
            })
          }
        >
          Resend setup link
        </Button>
      )}
      <Button
        variant="secondary"
        size="sm"
        aria-label={`${active ? "Switch off" : "Switch on"} ${who}`}
        disabled={status.isPending}
        busy={status.isPending}
        onClick={async () => {
          const answer = await confirm({
            title: `${active ? "Switch off" : "Switch on"} ${who}?`,
            body: active
              ? "They can't sign in, and every device they're signed in on is signed out. Their role stays, so you can switch them on again later."
              : "They can sign in again, with the same role as before.",
            confirmLabel: active ? "Switch off" : "Switch on",
            danger: active,
          });
          if (!answer.ok) return;
          status.mutate(
            { id: member.id, active: !active },
            {
              onSuccess: () => toast(active ? `${who} is switched off` : `${who} is switched on`),
              onError: (error) => toast(errorMessage(error, "That didn't work.")),
            },
          );
        }}
      >
        {active ? "Switch off" : "Switch on"}
      </Button>
    </>
  );
}

const MOBILE_PROBLEM = "Enter an 11-digit mobile number starting with 09.";

/** UI34-2: name, mobile and role (Viewer unless chosen). Afterwards the setup link, once. */
function AddAdmin() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus aria-hidden="true" className="size-4" />
        Add admin
      </Button>
      {open && <AddAdminModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** 09171234567 or +639171234567 → +639171234567, to show it the way it'll be texted. */
function asE164(value: string): string {
  const digits = value.replace(/[\s-]/g, "");
  return digits.startsWith("0") ? `+63${digits.slice(1)}` : digits;
}

function AddAdminModal({ onClose }: { onClose: () => void }) {
  const add = useAddAdmin();
  const roles = useAdminRoles();
  const confirm = useAdminConfirm();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [access, setAccess] = useState<AdminRoleKey>("viewer");
  const [tried, setTried] = useState(false);
  const nameProblem = tried && !name.trim() ? "Enter their name." : null;
  const mobileProblem = tried && !validMobile(mobile) ? MOBILE_PROBLEM : null;
  const done = add.data;
  const role = roles.data?.find((r) => r.key === access);
  const label = role?.label ?? access;
  return (
    <Modal title="Add an admin" onClose={onClose} size="sm">
      {done ? (
        <div className="grid gap-4">
          <p role="status" className="rounded-lg bg-ad-green-soft p-3 text-ad-green">
            {done.member.name} is added as {label}. The setup link was sent to {formatPhone(done.sent_to)}.
          </p>
          <p className="text-sm text-ad-muted">
            It works once, for 24 hours. They set up their authenticator app and password from it. Not arriving? Use Resend setup link on their row.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setTried(true);
            if (!name.trim() || !validMobile(mobile) || add.isPending) return;
            // UI35: nothing is created until they confirm.
            const answer = await confirm({
              title: `Add ${name.trim()} as ${label}?`,
              body: `We'll text a setup link to ${formatPhone(asE164(mobile))}. It works once, for 24 hours. ${role?.summary ?? ""}`.trim(),
              confirmLabel: "Add and send link",
            });
            if (!answer.ok) return;
            add.mutate({ name: name.trim(), mobile: mobile.trim(), access });
          }}
        >
          <Field label="Name" error={nameProblem}>
            <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" maxLength={80} />
          </Field>
          <Field label="Mobile" hint="Their own number. The setup link is texted here." error={mobileProblem}>
            <Input value={mobile} onChange={(event) => setMobile(event.target.value)} inputMode="tel" autoComplete="off" />
          </Field>
          <Field label="Role" hint={role?.summary}>
            <Select value={access} onChange={(event) => setAccess(event.target.value as AdminRoleKey)}>
              {(roles.data ?? [{ key: "viewer", label: "Viewer" }]).map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          {add.isError && (
            <p role="alert" className="text-ad-red">
              {errorMessage(add.error, "The admin could not be added.")}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={add.isPending} busy={add.isPending}>
              Add admin
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function TeamDesk() {
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Admin team"
        description="Who has admin access, and what each person can change."
        actions={
          <Can cap="team">
            <AddAdmin />
          </Can>
        }
      />
      <Team />
    </div>
  );
}
