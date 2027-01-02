"use client";

/**
 * UI87-6: when every sign-up step is done the rider checks it all in one
 * place (details, both photos, the video), then confirms sending it to Openow.
 * The review opens by itself once; "Review and submit" opens it again.
 */
import { Check, Send } from "lucide-react";
import { useState } from "react";

import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { ownPhotoUrl, type Rider, useSubmitSignUp } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatTo } from "@/features/auth/EntryFrame";

export function isReady(rider: Rider): boolean {
  return Boolean(rider.name && rider.has_license && rider.has_selfie && rider.orientation_done);
}

/** "Jan 2", in Philippine time. */
export function sentOn(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric" });
}

export function useMobile(): string {
  const me = useMe();
  return me.data?.mobile ? formatTo(me.data.mobile) : "your number";
}

export function SubmitReview({ rider }: { rider: Rider }) {
  const [step, setStep] = useState<"review" | "confirm" | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const submit = useSubmitSignUp();
  const mobile = useMobile();

  if (!isReady(rider) || rider.submitted_at) return null;
  // Opens by itself the first time everything is done; closing keeps it closed.
  const open = step ?? (dismissed ? null : "review");
  const close = () => {
    setStep(null);
    setDismissed(true);
  };

  return (
    <>
      <section aria-labelledby="submit-card" className="grid gap-3 rounded-card border border-brand/30 bg-brand-soft p-5">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-white">
            <Check className="size-5" strokeWidth={3} />
          </span>
          <div className="grid gap-0.5">
            <h2 id="submit-card" className="font-bold">
              Everything is in
            </h2>
            <p className="text-sm text-muted">Check your details and photos, then send them to Openow.</p>
          </div>
        </div>
        <Button size="lg" onClick={() => setStep("review")}>
          <Send aria-hidden="true" className="size-5" />
          Review and submit
        </Button>
      </section>

      {open === "review" && (
        <Dialog title="Check your sign-up" onClose={close} className="md:max-w-xl">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <Fact label="Name">{rider.name}</Fact>
            <Fact label="Town">{rider.area_name}</Fact>
            <Fact label="Home">{rider.place_label || "Not set"}</Fact>
            <Fact label="Mobile">
              <span className="r-num">{mobile}</span>
            </Fact>
            <Fact label="Orientation">Watched</Fact>
          </dl>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Thumb src={ownPhotoUrl("license")} alt="Your driver's license" caption="Driver's license" />
            <Thumb src={ownPhotoUrl("selfie")} alt="Your selfie" caption="Selfie" />
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" size="lg" onClick={close}>
              Go back and edit
            </Button>
            <Button size="lg" onClick={() => setStep("confirm")}>
              Submit for review
            </Button>
          </div>
        </Dialog>
      )}

      {open === "confirm" && (
        <Dialog title="Submit for review?" onClose={() => setStep("review")}>
          <p className="text-[1.0625rem]">
            Openow checks your details and documents. This can take some time. If everything is in order, you&apos;re approved and we text you at{" "}
            <span className="r-num font-semibold whitespace-nowrap">{mobile}</span>.
          </p>
          {submit.isError && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {errorMessage(submit.error, "It could not be sent. Try again.")}
            </p>
          )}
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" size="lg" onClick={() => setStep("review")}>
              Not yet
            </Button>
            <Button size="lg" disabled={submit.isPending} onClick={() => submit.mutate(undefined, { onSuccess: () => setStep(null) })}>
              {submit.isPending ? "Sending…" : "Submit"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:contents">
      <dt className="text-sm text-muted sm:pt-0.5">{label}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

function Thumb({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return (
    <figure className="grid gap-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- the rider's own private photo, never cached */}
      <img src={src} alt={alt} className="aspect-[4/3] w-full rounded-control bg-canvas object-cover ring-1 ring-line" />
      <figcaption className="text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}
