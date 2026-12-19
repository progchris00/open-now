"use client";

/**
 * Who reaches the rider pages (R1). Not signed in: sign in. A customer:
 * sign up for a town. Waiting: the checklist (license, selfie, orientation
 * video). Approved: the page.
 */
import { Bike, Camera, Check, Clock, HandCoins, PlayCircle, Wallet } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { useMe } from "@/api/auth";
import { useAreas } from "@/api/catalog";
import { errorMessage } from "@/api/client";
import {
  type Rider,
  useOrientationDone,
  useRiderMe,
  useRiderPhoto,
  useRiderSignUp,
} from "@/api/rider";
import { Button, buttonVariants } from "@/components/ui/button";
import { PlacePicker } from "@/components/places/PlacePicker";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { Banner, StatusPill } from "./ui";

const STEPS = ["Details", "License", "Selfie", "Orientation"];

/** UI38-2: how far along the sign-up is (details, license, selfie, orientation). */
function Progress({ done }: { done: number }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{done === 0 ? "Step 1 of 4" : `${done} of 4 done`}</span>
        <span className="text-muted">{STEPS[Math.min(done, 3)]}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Sign-up progress"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={done}
        className="grid grid-cols-4 gap-1.5"
      >
        {STEPS.map((step, index) => (
          <span key={step} className={cn("h-1.5 rounded-full", index < done ? "bg-brand" : "bg-line")} />
        ))}
      </div>
    </div>
  );
}

const PERKS: [typeof Wallet, string][] = [
  [Wallet, "Keep your whole delivery fee"],
  [Clock, "Go online only when you want"],
  [HandCoins, "Pay the shop from your cash, collect from the customer. No end-of-day handover."],
];

function SignUp() {
  const areas = useAreas();
  const signUp = useRiderSignUp();
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  // UI15-3: where the rider lives (optional), from the PSGC list.
  const [home, setHome] = useState<string | null>(null);
  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <div className="grid gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
          <Bike aria-hidden="true" className="size-6" />
        </span>
        <h1 className="text-[1.75rem] leading-tight font-bold">Deliver with Openow</h1>
        <ul className="grid gap-2">
          {PERKS.map(([Icon, text]) => (
            <li key={text} className="flex items-start gap-2.5 text-sm">
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
              {text}
            </li>
          ))}
        </ul>
      </div>
      <Progress done={0} />
      <form
        className="grid gap-4 rounded-card border border-line bg-surface p-5 shadow-raised"
        onSubmit={(event) => {
          event.preventDefault();
          if (area && name.trim()) signUp.mutate({ area: Number(area), name: name.trim(), ...(home ? { place: home } : {}) });
        }}
      >
        <Field label="Your full name" hint="Customers see this name when you bring their order.">
          <Input
            required
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Town you will deliver in">
          <Select required value={area} onChange={(event) => setArea(event.target.value)}>
            <option value="">Choose…</option>
            {areas.data?.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-1.5">
          <p className="font-bold">
            Where you live <span className="font-normal text-muted">(optional)</span>
          </p>
          <PlacePicker value={home} onChange={(picked) => setHome(picked?.code ?? null)} />
        </div>
        {signUp.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(signUp.error, "Signing up failed. Try again.")}
          </p>
        )}
        <Button type="submit" size="lg" disabled={signUp.isPending}>
          Sign up as a rider
        </Button>
      </form>
    </div>
  );
}

function StepCard({ n, title, done, children }: { n: number; title: string; done: boolean; children?: ReactNode }) {
  return (
    <li className="grid gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
            done ? "bg-brand text-on-fill" : "bg-canvas text-muted",
          )}
        >
          {done ? <Check className="size-4" /> : n}
        </span>
        <h2 className="flex-1 font-semibold">{title}</h2>
        <StatusPill tone={done ? "green" : "neutral"}>{done ? "Done" : "To do"}</StatusPill>
      </div>
      {children}
    </li>
  );
}

function PhotoStep({ kind, label, done }: { kind: "license" | "selfie"; label: string; done: boolean }) {
  const upload = useRiderPhoto();
  return (
    <div className="grid gap-2">
      {done && <p className="text-sm font-semibold text-brand">{label} received.</p>}
      {/* A big tap target; the file input inside keeps its own name. */}
      <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-field bg-canvas px-4 font-semibold text-brand hover:bg-brand-soft/50 focus-within:ring-3 focus-within:ring-focus/50">
        <Camera aria-hidden="true" className="size-5" />
        {upload.isPending ? "Uploading…" : done ? "Take a new photo" : kind === "selfie" ? "Take a selfie" : "Take a photo"}
        <input
          type="file"
          aria-label={label}
          accept="image/jpeg,image/png,image/webp"
          capture={kind === "selfie" ? "user" : "environment"}
          className="sr-only"
          onChange={(event) => {
            const photo = event.target.files?.[0];
            if (photo) upload.mutate({ kind, photo });
          }}
        />
      </label>
      {upload.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(upload.error, "The photo could not be uploaded.")}
        </p>
      )}
    </div>
  );
}

function Checklist({ rider }: { rider: Rider }) {
  const orientation = useOrientationDone();
  const done = 1 + Number(rider.has_license) + Number(rider.has_selfie) + Number(rider.orientation_done);
  return (
    <div className="mx-auto grid w-full max-w-lg gap-5">
      <h1 className="text-[1.75rem] leading-tight font-bold">Rider sign-up</h1>
      <Banner tone="amber" title="Waiting for approval">
        Finish the steps below; we will text you when you&apos;re approved.
      </Banner>
      <Progress done={done} />
      <ol className="grid gap-3">
        <StepCard n={1} title="Your details" done />
        <StepCard n={2} title="Driver's license photo" done={rider.has_license}>
          <PhotoStep kind="license" label="Driver's license" done={rider.has_license} />
        </StepCard>
        <StepCard n={3} title="Selfie" done={rider.has_selfie}>
          <PhotoStep kind="selfie" label="Selfie" done={rider.has_selfie} />
        </StepCard>
        <StepCard n={4} title="Orientation video" done={rider.orientation_done}>
          <div className="grid gap-2">
            <a
              className="inline-flex items-center gap-2 font-semibold text-brand underline underline-offset-2"
              href={rider.orientation_url}
              target="_blank"
              rel="noreferrer"
            >
              <PlayCircle aria-hidden="true" className="size-5" />
              Watch the orientation video
            </a>
            {rider.orientation_done ? (
              <p className="text-sm font-semibold text-brand">Orientation done.</p>
            ) : (
              <Button variant="secondary" onClick={() => orientation.mutate(undefined)}>
                I watched the video
              </Button>
            )}
          </div>
        </StepCard>
      </ol>
    </div>
  );
}

export function RiderGate({ children }: { children: (rider: Rider) => ReactNode }) {
  const rider = useRiderMe();
  const me = useMe();

  if (rider.isPending) return <LoadingState />;
  if (rider.isError) {
    return <ErrorState message="Your rider account could not be loaded." onRetry={() => void rider.refetch()} />;
  }
  if (rider.data === null) {
    if (me.isPending) return <LoadingState />;
    if (!me.data) {
      return (
        <EmptyState title="Sign in with your mobile number to deliver.">
          <Link href="/sign-in?next=/rider" className={buttonVariants({ className: "mt-2" })}>
            Sign in
          </Link>
        </EmptyState>
      );
    }
    return <SignUp />;
  }
  if (rider.data.status !== "approved") return <Checklist rider={rider.data} />;
  return children(rider.data);
}
