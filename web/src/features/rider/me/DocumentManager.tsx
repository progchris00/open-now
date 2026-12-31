"use client";

/**
 * UI78: the rider's documents: view, replace and delete. On an approved (or
 * paused) account any change goes back to Openow for review, so the rider is
 * told first: no deliveries until Openow approves. The server refuses while
 * a delivery is in progress and says why.
 */
import { Camera, Eye, Trash2 } from "lucide-react";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { ownPhotoUrl, type Rider, useDeleteRiderPhoto, useRiderPhoto } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/features/rider/ui";

type Kind = "license" | "selfie";
const LABEL: Record<Kind, string> = { license: "Driver's license", selfie: "Selfie" };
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

  return (
    <li aria-label={name} className="grid gap-3 px-5 py-4">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="font-medium">{name}</span>
        <StatusPill tone={has ? "green" : "amber"}>{has ? "Received" : "Missing"}</StatusPill>
      </div>
      <div className="flex flex-wrap gap-2">
        {has && (
          <Button variant="secondary" disabled={busy} onClick={() => setViewing(true)}>
            <Eye aria-hidden="true" className="size-5" />
            View
          </Button>
        )}
        <label
          htmlFor={fileId}
          className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-control border border-line bg-surface px-4 font-semibold text-ink hover:bg-canvas has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand"
        >
          <Camera aria-hidden="true" className="size-5" />
          {upload.isPending ? "Sending…" : has ? "Replace" : "Add"}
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
        </label>
        {has && (
          <Button variant="secondary" disabled={busy} onClick={() => void del()} className="text-danger">
            <Trash2 aria-hidden="true" className="size-5" />
            Delete
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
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

/** `receivedOnly`: the sign-up checklist already asks for what's missing. */
export function DocumentManager({ rider, receivedOnly = false }: { rider: Rider; receivedOnly?: boolean }) {
  const reviewed = rider.status === "approved" || rider.status === "paused";
  const kinds = (["license", "selfie"] as const).filter((kind) => !receivedOnly || (kind === "license" ? rider.has_license : rider.has_selfie));
  if (kinds.length === 0) return null;
  return (
    <ul aria-label="Your documents" className="grid divide-y divide-line overflow-hidden rounded-card bg-surface">
      {kinds.map((kind) => (
        <DocumentRow key={kind} kind={kind} has={Boolean(kind === "license" ? rider.has_license : rider.has_selfie)} reviewed={reviewed} />
      ))}
    </ul>
  );
}
