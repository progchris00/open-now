"use client";

/**
 * UI34-1 Admin team: who has admin access and what each may change. Moved
 * out of Security, which is now only about your own account. Every admin
 * can see it; only Full admins change roles (UI31-7, UI33-1); owners reset
 * another admin's authenticator (UI10-7).
 */
import { useState } from "react";

import { useAdminRoles, useAdminTeam, useOwnerReset, useSetAdminAccess } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select } from "../ui/field";
import { OtpInput } from "../ui/otp";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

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
    <section aria-label="Admin team" className="grid gap-3">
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


export function TeamDesk() {
  return (
    <div className="grid gap-6">
      <PageHeader title="Admin team" description="Who has admin access, and what each person can change." />
      <Team />
    </div>
  );
}
