"use client";

/** UI7-1 The admin's own profile, read-only for now. */
import { useMe } from "@/api/auth";

import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { Skeleton } from "../ui/states";
import { initialOf } from "../shell/ProfileMenu";

const ROLES: Record<string, string> = { admin: "Admin", shop: "Shop", rider: "Rider", customer: "Customer" };

export function ProfileDesk() {
  const me = useMe();
  const who = me.data;
  return (
    <div className="grid gap-6">
      <PageHeader title="Profile" description="The account you are signed in with." />
      {me.isPending ? (
        <Skeleton label="Loading your profile" lines={3} />
      ) : (
        <section aria-label="Your account" className="flex max-w-xl flex-wrap items-center gap-5 rounded-xl border border-ad-line bg-ad-surface p-5">
          <span aria-hidden="true" className="grid size-16 place-content-center rounded-full bg-ad-green-soft text-2xl font-semibold text-ad-green">
            {initialOf(who)}
          </span>
          <dl className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-0.5">
              <dt className="text-sm text-ad-muted">Name</dt>
              <dd className="font-semibold">{who?.name || "Not set"}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-sm text-ad-muted">Mobile</dt>
              <dd className="ad-num font-semibold">{formatPhone(who?.mobile)}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-sm text-ad-muted">Role</dt>
              <dd className="font-semibold">{ROLES[who?.role ?? ""] ?? who?.role}</dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
