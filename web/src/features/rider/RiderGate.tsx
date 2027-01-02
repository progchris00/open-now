"use client";

/**
 * Who reaches the rider pages (R1). Not signed in: sign in. A customer:
 * sign up for a town. Waiting: the checklist (license, selfie, orientation
 * video). Approved: the page.
 */
import { Bike, Camera, Check, Clock, HandCoins, PlayCircle, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

import { useMe } from "@/api/auth";
import { useAreas } from "@/api/catalog";
import { ApiError, errorMessage } from "@/api/client";
import { type Rider, useOrientationDone, useRiderMe, useRiderPhoto, useRiderSignUp } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { PlacePicker } from "@/components/places/PlacePicker";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { SignedInLock } from "@/features/account/LockedScreen";
import { PausedFor } from "@/features/account/PausedNotice";

import { DocumentManager } from "./me/DocumentManager";
import { RiderWelcome } from "./RiderWelcome";
import { cn } from "@/lib/cn";

import { ActionDock } from "./kit/layout";
import { StatusPill } from "./ui";
import { SubmitReview, sentOn, useMobile } from "./SubmitReview";

const STEPS = ["Details", "License", "Selfie", "Orientation"];

/** UI38-2 / UI51-2: how far along the sign-up is: a segmented bar, then every step by name. */
function Progress({ done }: { done: number }) {
  const now = Math.min(done, 3);
  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-bold">{done === 0 ? "Step 1 of 4" : `${done} of 4 done`}</span>
        {done < 4 && <span className="text-muted">Next: {STEPS[now]}</span>}
      </div>
      <div role="progressbar" aria-label="Sign-up progress" aria-valuemin={0} aria-valuemax={4} aria-valuenow={done} className="grid grid-cols-4 gap-1.5">
        {STEPS.map((step, index) => (
          <span
            key={step}
            className={cn("h-2 rounded-full transition-colors duration-300", index < done ? "bg-brand" : index === now ? "bg-sodium" : "bg-line")}
          />
        ))}
      </div>
      <ol aria-label="Sign-up steps" className="grid grid-cols-4 gap-1.5 text-xs sm:text-sm">
        {STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={index === now && done < 4 ? "step" : undefined}
            className={cn("flex min-w-0 items-center gap-1", index === now ? "font-bold text-ink" : "text-muted")}
          >
            {index < done && <Check aria-hidden="true" className="size-3.5 shrink-0 text-brand" strokeWidth={3} />}
            <span className="truncate">{step}</span>
            {index === now && done < 4 && <span className="sr-only">, now</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

const PERKS: [typeof Wallet, string][] = [
  [Wallet, "Keep your whole delivery fee"],
  [Clock, "Go online only when you want"],
  [HandCoins, "No end-of-day cash handover"],
];

/** UI51-2: the dark header panel every sign-up screen opens with. */
function Hero({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section
      data-hero=""
      aria-labelledby="rider-hero"
      className="relative isolate overflow-hidden rounded-card bg-night p-5 text-on-night shadow-raised sm:p-7"
    >
      {/* UI52-2: a rider photo (from Openow's own photos, no text) faded into the panel. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static photo */}
      <img
        data-hero-photo=""
        src="/bg/card-rider.webp"
        alt=""
        width={960}
        height={600}
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-full object-cover opacity-30 [mask-image:linear-gradient(to_left,black_25%,transparent_90%)] sm:w-4/5"
      />
      <span className="grid size-11 place-items-center rounded-full bg-sodium text-on-sodium">
        <Bike aria-hidden="true" className="size-6" />
      </span>
      <h1 id="rider-hero" className="mt-4 text-[1.875rem] leading-tight font-extrabold tracking-tight sm:text-[2.25rem]">
        {title}
      </h1>
      {children}
    </section>
  );
}

/** UI68 / UI69: already_a_rider from the details form: the warning lives on /join/rider. */
function AlreadyRedirect() {
  const router = useRouter();
  useEffect(() => router.replace("/join/rider"), [router]);
  return null;
}

function SignUp() {
  const areas = useAreas();
  const signUp = useRiderSignUp();
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  // UI15-3: where the rider lives (optional), from the PSGC list.
  const [home, setHome] = useState<string | null>(null);
  return (
    // UI86-4: desktop, the hero and progress in a sticky left column, the work on the right.
    <div className="relative isolate mx-auto grid w-full max-w-xl gap-5 lg:max-w-5xl lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div data-signup-intro="" className="grid gap-5 lg:sticky lg:top-24">
        <Hero title="Deliver with Openow">
          <p className="mt-1.5 max-w-sm text-night-muted">Your town, your hours. Sign up in four short steps.</p>
          <ul aria-label="Why ride with Openow" className="mt-5 flex flex-wrap gap-2">
            {PERKS.map(([Icon, text]) => (
              <li key={text} className="inline-flex items-center gap-2 rounded-full border border-night-line bg-white/5 px-3 py-1.5 text-sm font-semibold">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-sodium" />
                {text}
              </li>
            ))}
          </ul>
        </Hero>
        <Progress done={0} />
      </div>
      <div className="grid gap-5">
        <form
          id="rider-signup"
          className="grid gap-5 rounded-card border border-line bg-surface p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (area && name.trim()) signUp.mutate({ area: Number(area), name: name.trim(), ...(home ? { place: home } : {}) });
          }}
        >
          <h2 className="text-lg font-bold">Your details</h2>
          <Field label="Your full name" hint="Customers see this name when you bring their order.">
            <Input required autoComplete="name" className="h-13 text-[1.0625rem]" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Town you will deliver in">
            <Select required className="h-13 text-[1.0625rem]" value={area} onChange={(event) => setArea(event.target.value)}>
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
          {/* UI68: a rider account already exists for this number (e.g. another tab). */}
          {signUp.error instanceof ApiError && (signUp.error.body as { code?: string } | null)?.code === "already_a_rider" ? (
            <AlreadyRedirect />
          ) : (
            signUp.isError && (
              <p role="alert" className="text-danger">
                {errorMessage(signUp.error, "Signing up failed. Try again.")}
              </p>
            )
          )}
        </form>
        {/* In thumb reach on phones (above the tab bar); in the flow on wider screens. */}
        <ActionDock>
          <div data-sticky-cta="" className="grid">
            <Button type="submit" form="rider-signup" size="lg" className="min-h-14 w-full text-lg" disabled={signUp.isPending}>
              Sign up as a rider
            </Button>
          </div>
        </ActionDock>
      </div>
    </div>
  );
}

/** UI51-2: a step row: done steps fold to one line; steps to do stay open. */
function StepRow({ title, done, doneText, children }: { title: string; done: boolean; doneText?: string; children?: ReactNode }) {
  return (
    <li data-step={done ? "done" : "todo"} className={cn("rounded-card border bg-surface", done ? "border-line" : "border-sodium/50 shadow-raised")}>
      <div className="flex items-center gap-3 p-4">
        <span
          aria-hidden="true"
          className={cn("grid size-9 shrink-0 place-items-center rounded-full", done ? "bg-brand text-on-fill" : "bg-sodium-soft text-sodium-ink")}
        >
          {done ? <Check className="size-5" strokeWidth={3} /> : <Clock className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{title}</h2>
          {done && doneText && <p className="text-sm text-muted">{doneText}</p>}
        </div>
        <StatusPill tone={done ? "green" : "neutral"}>{done ? "Done" : "To do"}</StatusPill>
      </div>
      {!done && children && <div className="border-t border-line p-4">{children}</div>}
    </li>
  );
}

function PhotoStep({ kind, label }: { kind: "license" | "selfie"; label: string }) {
  const upload = useRiderPhoto();
  return (
    <div className="grid gap-2">
      {/* A big tap target; the file input inside keeps its own name. */}
      <label className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-field bg-canvas px-4 text-[1.0625rem] font-semibold text-brand hover:bg-brand-soft/50 focus-within:ring-3 focus-within:ring-focus/50">
        <Camera aria-hidden="true" className="size-6" />
        {upload.isPending ? "Uploading…" : kind === "selfie" ? "Take a selfie" : "Take a photo"}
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
  const mobile = useMobile();
  // UI87-6: sent to Openow (cleared again when a document changes).
  const submitted = rider.submitted_at;
  const done = 1 + Number(rider.has_license) + Number(rider.has_selfie) + Number(rider.orientation_done);
  return (
    // UI86-4: desktop, the hero and progress in a sticky left column, the work on the right.
    <div className="relative isolate mx-auto grid w-full max-w-xl gap-5 lg:max-w-5xl lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div data-signup-intro="" className="grid gap-5 lg:sticky lg:top-24">
        {/* UI78: an approved rider who changed a document is back in review. */}
        <Hero title={submitted ? "Submitted for review" : rider.docs_changed_at ? "Openow is checking your documents" : "Rider sign-up"}>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-sodium px-3 py-1.5 text-sm font-bold text-on-sodium">
            <Clock aria-hidden="true" className="size-4" />
            Waiting for approval
          </p>
          <p className="mt-2 max-w-sm text-night-muted">
            {submitted
              ? `Sent ${sentOn(submitted)}. Openow checks your details and documents; this can take some time. We text you at ${mobile} when you're approved.`
              : rider.docs_changed_at
                ? "Your documents changed, so you can't take deliveries until Openow approves them. We will text you."
                : "Finish the steps below; we will text you when you're approved."}
          </p>
        </Hero>
        <Progress done={done} />
      </div>
      <div className="grid gap-5">
        <SubmitReview rider={rider} />
        <ol aria-label="Your steps" className="grid gap-3">
          <StepRow title="Your details" done doneText={rider.name ? `${rider.name}, ${rider.area_name ?? ""}`.replace(/, $/, "") : undefined} />
          <StepRow title="Driver's license photo" done={rider.has_license} doneText="Driver's license received.">
            <PhotoStep kind="license" label="Driver's license" />
          </StepRow>
          <StepRow title="Selfie" done={rider.has_selfie} doneText="Selfie received.">
            <PhotoStep kind="selfie" label="Selfie" />
          </StepRow>
          <StepRow title="Orientation video" done={rider.orientation_done} doneText="Orientation done.">
            <div className="grid gap-3">
              <a
                className="inline-flex items-center gap-2 font-semibold text-brand underline underline-offset-2"
                href={rider.orientation_url}
                target="_blank"
                rel="noreferrer"
              >
                <PlayCircle aria-hidden="true" className="size-5" />
                Watch the orientation video
              </a>
              <Button variant="secondary" size="lg" disabled={orientation.isPending} onClick={() => orientation.mutate(undefined)}>
                I watched the video
              </Button>
            </div>
          </StepRow>
        </ol>
        {(rider.has_license || rider.has_selfie) && (
          <section aria-labelledby="checklist-docs" className="grid gap-2">
            <h2 id="checklist-docs" className="px-1 text-sm font-bold text-muted">
              Received documents
            </h2>
            <DocumentManager rider={rider} receivedOnly />
          </section>
        )}
      </div>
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
      // UI65: signed out: the rider welcome (sign in, or become a rider).
      return <RiderWelcome />;
    }
    return <SignUp />;
  }
  // UI56: disabled by an admin: the locked screen with their reason.
  if (rider.data.status === "disabled") return <SignedInLock as="rider" reason={rider.data.status_reason ?? ""} />;
  // UI58: paused: the app, with the paused notice over it (it can be closed).
  if (rider.data.status === "paused") {
    return (
      <>
        {children(rider.data)}
        <PausedFor who="rider" reason={rider.data.status_reason ?? ""} until={rider.data.paused_until} />
      </>
    );
  }
  if (rider.data.status !== "approved") return <Checklist rider={rider.data} />;
  return children(rider.data);
}

/**
 * UI54: /rider/sign-up, where Join's "Start delivering" lands. Guests sign in
 * first and come back here; people who are already riders go to Ride.
 */
export function RiderSignUpGate() {
  const router = useRouter();
  const rider = useRiderMe();
  const me = useMe();
  const guest = rider.data === null && !me.isPending && !me.data;
  const isRider = Boolean(rider.data);

  useEffect(() => {
    // UI69: the number is taken on /join/rider, and a rider is warned there.
    if (guest || isRider) router.replace("/join/rider");
  }, [guest, isRider, router]);

  if (rider.isError) {
    return <ErrorState message="Your rider account could not be loaded." onRetry={() => void rider.refetch()} />;
  }
  if (rider.isPending || me.isPending || guest || isRider) return <LoadingState />;
  return <SignUp />;
}
