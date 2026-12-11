"use client";

/**
 * Who reaches the rider pages (R1). Not signed in: sign in. A customer:
 * sign up for a town. Waiting: the checklist (license, selfie, orientation
 * video). Approved: the page.
 */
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
import { Card } from "@/components/ui/card";
import { PlacePicker } from "@/components/places/PlacePicker";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

function SignUp() {
  const areas = useAreas();
  const signUp = useRiderSignUp();
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  // UI15-3: where the rider lives (optional), from the PSGC list.
  const [home, setHome] = useState<string | null>(null);
  return (
    <Card className="mx-auto grid w-full max-w-lg gap-4">
      <h1 className="text-2xl font-bold">Deliver with Openow</h1>
      <p className="text-muted">
        You pay the shop at pickup from your own cash, collect from the customer
        and keep your delivery fee. No end-of-day handover.
      </p>
      <form
        className="grid gap-3"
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
    </Card>
  );
}

function PhotoStep({ kind, label, done }: { kind: "license" | "selfie"; label: string; done: boolean }) {
  const upload = useRiderPhoto();
  return (
    <div className="grid gap-1">
      {done && <p className="font-bold text-brand">{label} received.</p>}
      <Field label={label}>
        <Input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture={kind === "selfie" ? "user" : "environment"}
          onChange={(event) => {
            const photo = event.target.files?.[0];
            if (photo) upload.mutate({ kind, photo });
          }}
        />
      </Field>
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
  return (
    <Card className="mx-auto grid w-full max-w-lg gap-4">
      <h1 className="text-2xl font-bold">Rider sign-up</h1>
      <p className="rounded-control bg-warning-soft p-3 text-warning">
        Waiting for approval. Finish the steps below; we will text you.
      </p>
      <PhotoStep kind="license" label="Driver's license" done={rider.has_license} />
      <PhotoStep kind="selfie" label="Selfie" done={rider.has_selfie} />
      <div className="grid gap-2">
        <a
          className="font-bold text-brand underline"
          href={rider.orientation_url}
          target="_blank"
          rel="noreferrer"
        >
          Watch the orientation video
        </a>
        {rider.orientation_done ? (
          <p className="font-bold text-brand">Orientation done.</p>
        ) : (
          <Button variant="secondary" onClick={() => orientation.mutate(undefined)}>
            I watched the video
          </Button>
        )}
      </div>
    </Card>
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
