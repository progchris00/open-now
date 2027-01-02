"use client";

/**
 * UI78: the rider's documents: view, replace and delete. On an approved (or
 * paused) account any change goes back to Openow for review, so the rider is
 * told first: no deliveries until Openow approves. The server refuses while
 * a delivery is in progress and says why.
 */
import { Camera, Eye, IdCard, PlayCircle, ScanFace, Trash2 } from "lucide-react";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { ownPhotoUrl, type Rider, useDeleteRiderPhoto, useRiderPhoto } from "@/api/rider";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/features/rider/ui";
import { cn } from "@/lib/cn";

type Kind = "license" | "selfie";
const LABEL: Record<Kind, string> = { license: "Driver's license", selfie: "Selfie" };
const HINT: Record<Kind, string> = { license: "Front side, clear and readable", selfie: "Your face, no cap or sunglasses" };
const lower = (kind: Kind) => (kind === "license" ? "driver's license" : "selfie");

function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    const body = error.body as { detail?: unknown; photo?: unknown } | null;
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.photo) && typeof body.photo[0] === "string") return body.photo[0];
  }
  return "That didn't work. Check your signal and try again.";
}

function DocumentRow({ kind, has, reviewed }: { kind: Kind; has: boolean; reviewed: boolean }) {
  const upload = useRiderPhoto();
  const remove = useDeleteRiderPhoto();
  const confirm = useConfirm();
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState("");
  const name = LABEL[kind];
  const busy = upload.isPending || remove.isPending;
  const fileId = `doc-${kind}`;

  const replace = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (reviewed && has) {
      const { ok } = await confirm({
        title: `Replace your ${lower(kind)}?`,
        body: "You can't take deliveries until Openow approves the new one. This usually takes a few hours.",
        confirmLabel: "Replace and send for review",
      });
      if (!ok) return;
    }
    upload.mutate({ kind, photo: file }, { onError: (e) => setError(messageOf(e)) });
  };

  const del = async () => {
    setError("");
    if (reviewed) {
      const { ok } = await confirm({
        title: `Delete your ${lower(kind)}?`,
        body: "You can't take deliveries until Openow approves a new one.",
        confirmLabel: "Delete and stop deliveries",
        danger: true,
      });
      if (!ok) return;
    }
    remove.mutate({ kind }, { onError: (e) => setError(messageOf(e)) });
  };

  const tile = has ? "bg-brand-soft text-brand" : "bg-sodium-soft text-sodium-ink";
  const Icon = kind === "license" ? IdCard : ScanFace;
  const action =
    "flex min-h-14 flex-col items-center justify-center gap-1 px-2 text-sm font-semibold hover:bg-canvas disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";
  const picker = (
    <input
      id={fileId}
      type="file"
      accept="image/*"
      capture={kind === "selfie" ? "user" : "environment"}
      aria-label={`${has ? "Replace" : "Add"} ${lower(kind)}`}
      disabled={busy}
      className="sr-only"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        void replace(file);
      }}
    />
  );

  return (
    <li aria-label={name} className="@container overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex items-start gap-3 p-4">
        <span aria-hidden="true" className={cn("grid size-12 shrink-0 place-items-center rounded-control", tile)}>
          <Icon className="size-6" />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-bold">{name}</span>
            <StatusPill tone={has ? "green" : "amber"}>{has ? "Received" : "Missing"}</StatusPill>
          </div>
          <p className="text-sm text-muted">{HINT[kind]}</p>
        </div>
      </div>

      {has ? (
        <div role="group" aria-label={`${name} actions`} className="grid grid-cols-1 divide-y divide-line border-t border-line @[15rem]:grid-cols-3 @[15rem]:divide-x @[15rem]:divide-y-0">
          <button type="button" disabled={busy} onClick={() => setViewing(true)} className={cn(action, "text-ink")}>
            <Eye aria-hidden="true" className="size-5" />
            View
          </button>
          <label htmlFor={fileId} className={cn(action, "cursor-pointer text-ink has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-brand")}>
            <Camera aria-hidden="true" className="size-5" />
            {upload.isPending ? "Sending…" : "Replace"}
            {picker}
          </label>
          <button type="button" disabled={busy} onClick={() => void del()} className={cn(action, "text-danger")}>
            <Trash2 aria-hidden="true" className="size-5" />
            {remove.isPending ? "Deleting…" : "Delete"}
          </button>
        </div>
      ) : (
        <div className="border-t border-line p-3">
          <label
            htmlFor={fileId}
            className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control bg-brand px-4 font-bold text-on-fill hover:opacity-90 has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
          >
            <Camera aria-hidden="true" className="size-5" />
            {upload.isPending ? "Sending…" : "Add photo"}
            {picker}
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="border-t border-line px-4 py-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {viewing && (
        <Dialog title={name} onClose={() => setViewing(false)} className="grid gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a private photo from the API, never optimised or cached */}
          <img src={ownPhotoUrl(kind)} alt={`Your ${lower(kind)}`} className="max-h-[70vh] w-full rounded-card bg-canvas object-contain" />
          <p className="text-sm text-muted">Only you and Openow can see this photo.</p>
        </Dialog>
      )}
    </li>
  );
}

/**
 * `receivedOnly`: the sign-up checklist already asks for what's missing.
 * `showOrientation`: Me lists the orientation in the same section.
 */
export function DocumentManager({ rider, receivedOnly = false, showOrientation = false }: { rider: Rider; receivedOnly?: boolean; showOrientation?: boolean }) {
  const reviewed = rider.status === "approved" || rider.status === "paused";
  const kinds = (["license", "selfie"] as const).filter((kind) => !receivedOnly || (kind === "license" ? rider.has_license : rider.has_selfie));
  if (kinds.length === 0) return null;
  return (
    <div className="@container grid gap-2">
      {reviewed && <p className="px-1 text-sm text-muted">Changing a document pauses deliveries until Openow checks it.</p>}
      {/* UI82: side by side when there is room (desktop Me); one column in narrow places. */}
      <ul aria-label="Your documents" className="grid grid-cols-[minmax(0,1fr)] gap-3 @[40rem]:grid-cols-2">
        {kinds.map((kind) => (
          <DocumentRow key={kind} kind={kind} has={Boolean(kind === "license" ? rider.has_license : rider.has_selfie)} reviewed={reviewed} />
        ))}
        {showOrientation && (
          <li className="col-span-full flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 py-3">
            <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-full", rider.orientation_done ? "bg-brand-soft text-brand" : "bg-sodium-soft text-sodium-ink")}>
              <PlayCircle className="size-5" />
            </span>
            <span className="flex-1 font-semibold">Orientation video</span>
            <StatusPill tone={rider.orientation_done ? "green" : "amber"}>{rider.orientation_done ? "Done" : "To do"}</StatusPill>
          </li>
        )}
      </ul>
    </div>
  );
}
