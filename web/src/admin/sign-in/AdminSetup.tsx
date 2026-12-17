"use client";

/**
 * UI34-2: a new admin opens the setup link from their text and sets a
 * password. Their first sign-in then sets up the authenticator app.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { useAdminSetup } from "@/api/admin";
import { ApiError } from "@/api/client";

import { strength } from "../security/SecurityDesk";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";

function problem(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return "Too many tries. Wait 15 minutes and try again.";
  const body = error instanceof ApiError ? (error.body as { code?: string; detail?: string } | null) : null;
  if (body?.code === "link_expired") return "This link has expired or was already used. Ask a Full admin to send a new one.";
  if (body?.code === "weak_password") return body.detail ?? "Choose a stronger password.";
  return "Can't reach Openow. Check the connection and try again.";
}

export function AdminSetup() {
  const token = useSearchParams().get("token") ?? "";
  const setup = useAdminSetup();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const hint = strength(password);
  return (
    <main id="content" className="grid min-h-screen place-items-center px-4 py-10">
      <div className="grid w-full max-w-[26rem] gap-8">
        <div className="grid gap-2">
          <p className="text-lg font-bold text-ad-green">Openow admin</p>
          <h1 className="text-[30px] leading-tight font-bold">Set your password</h1>
          <p className="text-ad-muted">You were added as an admin. Choose a password, then sign in to set up your authenticator app.</p>
        </div>
        {!token ? (
          <p role="alert" className="rounded-lg bg-ad-amber-soft p-3 text-ad-amber-ink">
            This setup link is incomplete. Open the link from your text message again.
          </p>
        ) : setup.isSuccess ? (
          <div className="grid gap-4">
            <p role="status" className="rounded-lg bg-ad-green-soft p-3 text-ad-green">
              Password set. Sign in to set up your authenticator app.
            </p>
            <Link href="/admin/login" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-ad-green px-4 font-semibold text-white">
              Sign in
            </Link>
          </div>
        ) : (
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
              setup.mutate({ token, password });
            }}
          >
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
            <Button type="submit" disabled={setup.isPending}>
              Set password
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
