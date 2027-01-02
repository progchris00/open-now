"use client";

/**
 * UI8-2 The admin's own profile. The name can be edited (2-80 characters)
 * and confirms before → after. The sign-in number changes in steps: the
 * authenticator code and the new number, then the code texted to it.
 */
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";

import { useChangeNumber, useSendNumberCode, useUpdateName } from "@/api/account";
import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/client";

import { initialOf } from "../shell/ProfileMenu";
import { AlertSettings } from "@/features/merchant/AlertSettings";

import { Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input } from "../ui/field";
import { OtpInput } from "../ui/otp";
import { PageHeader } from "../ui/page-header";
import { formatPhone } from "../ui/phone";
import { Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const ROLES: Record<string, string> = { admin: "Admin", shop: "Shop", rider: "Rider", customer: "Customer" };
const RESEND_SECONDS = 60;

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-3 rounded-xl border border-ad-line bg-ad-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function NameCard({ name }: { name: string }) {
  const update = useUpdateName();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    const next = text.trim();
    if (next.length < 2 || next.length > 80) return setProblem("Use 2 to 80 characters.");
    setProblem(null);
    if (next === name) return setEditing(false);
    const answer = await confirm({
      title: "Change your name?",
      body: "Other admins see your name next to your changes.",
      change: { before: name || "Not set", after: next },
      confirmLabel: "Change name",
    });
    if (!answer.ok) return;
    update.mutate(next, {
      onSuccess: () => {
        setEditing(false);
        toast("Name changed");
      },
      onError: (error) => setProblem(errorMessage(error, "The name could not be changed.")),
    });
  };

  return (
    <Card
      title="Your name"
      action={
        !editing && (
          <IconButton label="Edit name" className="text-ad-green" onClick={() => (setText(name), setEditing(true))}>
            <Pencil aria-hidden="true" className="size-4" />
          </IconButton>
        )
      }
    >
      {editing ? (
        <form
          className="grid gap-3 sm:max-w-md"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Field label="Name" error={problem}>
            <Input value={text} maxLength={80} onChange={(e) => setText(e.target.value)} autoFocus />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" aria-label="Save name" disabled={update.isPending} busy={update.isPending}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => (setEditing(false), setProblem(null))}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-lg font-semibold">{name || "Not set"}</p>
      )}
    </Card>
  );
}

function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, () => setLeft(RESEND_SECONDS)] as const;
}

function ChangeNumber({ admin, onClose }: { admin: boolean; onClose: () => void }) {
  const send = useSendNumberCode();
  const change = useChangeNumber();
  const toast = useToast();
  const [mobile, setMobile] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"number" | "code">("number");
  const [problem, setProblem] = useState<string | null>(null);
  const [left, restart] = useCountdown();

  const sendCode = () => {
    setProblem(null);
    send.mutate(admin ? { mobile, authenticator_code: authCode } : mobile, {
      onSuccess: () => {
        setStep("code");
        setCode("");
        restart();
      },
      onError: (error) => setProblem(errorMessage(error, "The code could not be sent.")),
    });
  };

  return (
    <Drawer title="Change your number" onClose={onClose}>
      <div className="grid gap-4">
        {step === "number" ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              sendCode();
            }}
          >
            <p className="text-ad-muted">You sign in with this number. We text a code to the new one to check it is yours.</p>
            <Field label="New mobile number" hint="Like 0917 123 4567.">
              <Input inputMode="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </Field>
            {admin && (
              <Field label="Authenticator code" hint="From your authenticator app, so no one else can move your account.">
                <Input inputMode="numeric" maxLength={6} value={authCode} onChange={(e) => setAuthCode(e.target.value.replace(/\D/g, ""))} />
              </Field>
            )}
            {problem && (
              <p role="alert" className="text-sm text-ad-red">
                {problem}
              </p>
            )}
            <Button type="submit" disabled={send.isPending || mobile.trim().length < 10 || (admin && authCode.length !== 6)} busy={send.isPending}>
              Send code
            </Button>
          </form>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setProblem(null);
              change.mutate(
                { mobile, code },
                {
                  onSuccess: () => {
                    toast("Number changed. Use it next time you sign in.");
                    onClose();
                  },
                  onError: (error) => setProblem(errorMessage(error, "The number could not be changed.")),
                },
              );
            }}
          >
            <p className="text-ad-muted">We texted a code to {mobile}. It works for a few minutes.</p>
            <OtpInput label="Code from the text" value={code} onChange={setCode} invalid={Boolean(problem)} />
            {problem && (
              <p role="alert" className="text-sm text-ad-red">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={change.isPending || code.length !== 6} busy={change.isPending}>
                Change number
              </Button>
              <Button variant="secondary" disabled={left > 0 || send.isPending} onClick={() => (admin ? setStep("number") : sendCode())}>
                {left > 0 ? `Resend in ${left} s` : admin ? "Send a new code" : "Resend code"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Drawer>
  );
}

export function ProfileDesk() {
  const me = useMe();
  const who = me.data;
  const [changing, setChanging] = useState(false);
  return (
    <div className="grid gap-6">
      <PageHeader title="Profile" description="The account you are signed in with." />
      {me.isPending ? (
        <Skeleton label="Loading your profile" lines={3} />
      ) : (
        <div className="grid max-w-2xl gap-4">
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="grid size-16 place-content-center rounded-full bg-ad-green-soft text-2xl font-semibold text-ad-green">
              {initialOf(who)}
            </span>
            <div className="grid">
              <span className="text-sm text-ad-muted">Role</span>
              <span className="font-semibold">{ROLES[who?.role ?? ""] ?? who?.role}</span>
            </div>
          </div>
          <NameCard key={who?.name ?? ""} name={who?.name ?? ""} />
          {/* UI20-2: a chime and desktop notifications for new messages. */}
          <section className="rounded-xl border border-ad-line bg-ad-surface p-5">
            <AlertSettings who="admin" tone="admin" />
          </section>
          <Card
            title="Mobile number"
            action={
              <Button variant="secondary" size="sm" onClick={() => setChanging(true)}>
                Change number
              </Button>
            }
          >
            <p className="ad-num text-lg font-semibold">{formatPhone(who?.mobile)}</p>
            <p className="text-sm text-ad-muted">You sign in with this number.</p>
          </Card>
        </div>
      )}
      {changing && <ChangeNumber admin={who?.role === "admin"} onClose={() => setChanging(false)} />}
    </div>
  );
}
