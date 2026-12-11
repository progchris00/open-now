"use client";

/**
 * C7: the editable account: name, number (with a code sent to the new
 * number), saved addresses and delete. No profile photo (not needed to
 * deliver, and costly to moderate).
 */
import { useState } from "react";

import type { Account } from "@/api/auth";
import { PlacePicker } from "@/components/places/PlacePicker";
import {
  useAddresses,
  useChangeNumber,
  useDeleteAccount,
  useDeleteAddress,
  useSaveAddress,
  useSendNumberCode,
  useUpdateName,
} from "@/api/account";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/field";

export function NameForm({ account }: { account: Account }) {
  const save = useUpdateName();
  const [name, setName] = useState(account.name ?? "");
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(name.trim());
      }}
    >
      <Field label="Name" hint="2 to 80 characters." className="flex-1">
        <Input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" disabled={save.isPending}>
        Save name
      </Button>
      {save.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(save.error, "Your name could not be saved.")}
        </p>
      )}
    </form>
  );
}

export function NumberForm({ account }: { account: Account }) {
  const send = useSendNumberCode();
  const change = useChangeNumber();
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span>
          <span className="text-muted">Mobile number</span>{" "}
          <span className="font-bold">{account.mobile}</span>
        </span>
        {!open && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Change number
          </Button>
        )}
      </div>
      {open && (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!send.isSuccess) send.mutate(mobile);
            else change.mutate({ mobile, code }, { onSuccess: () => setOpen(false) });
          }}
        >
          <Field label="New mobile number">
            <Input inputMode="tel" required value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </Field>
          {send.isSuccess && (
            <Field label="Code sent to the new number">
              <Input inputMode="numeric" required value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
          )}
          <Button type="submit" className="justify-self-start" disabled={send.isPending || change.isPending}>
            {send.isSuccess ? "Change number" : "Send code"}
          </Button>
          {(send.isError || change.isError) && (
            <p role="alert" className="text-danger">
              {errorMessage(send.error ?? change.error, "The number could not be changed.")}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

const LABELS = { home: "Home", work: "Work", other: "Other" } as const;
const EMPTY = { label: "home" as const, barangay: "", place: null as string | null, street: "", landmark: "" };

export function AddressesCard() {
  const addresses = useAddresses();
  const save = useSaveAddress();
  const remove = useDeleteAddress();
  const [draft, setDraft] = useState<{ label: "home" | "work" | "other"; barangay: string; place: string | null; street: string; landmark: string } | null>(null);
  const [placeMissing, setPlaceMissing] = useState(false);

  return (
    <section aria-labelledby="addresses-heading" className="grid gap-2">
      <h2 id="addresses-heading" className="text-xl font-bold">
        Saved addresses
      </h2>
      <ul className="grid gap-2">
        {addresses.data?.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 rounded-control border border-line p-2">
            <span>
              <span className="font-bold">{LABELS[row.label ?? "home"]}</span>{" "}
              <span className="text-sm text-muted">
                {[row.street, row.place_label || row.barangay, row.landmark].filter(Boolean).join(", ")}
              </span>{" "}
              {row.is_default && <Badge tone="good">Default</Badge>}
            </span>
            <span className="flex gap-2">
              {!row.is_default && (
                <Button size="sm" variant="secondary" onClick={() => save.mutate({ id: row.id, body: { is_default: true } })}>
                  Make default
                </Button>
              )}
              <Button size="sm" variant="ghost" aria-label={`Delete ${LABELS[row.label ?? "home"]} address`} onClick={() => remove.mutate(row.id)}>
                Delete
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {draft ? (
        <form
          className="grid gap-2 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.place) return setPlaceMissing(true);
            const { place, ...rest } = draft;
            save.mutate({ body: { ...rest, place } }, { onSuccess: () => setDraft(null) });
          }}
        >
          <Field label="Label">
            <Select value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value as "home" })}>
              <option value="home">Home</option>
              <option value="work">Work</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <PlacePicker
            className="md:col-span-2"
            value={draft.place}
            error={placeMissing ? "Choose your barangay." : undefined}
            onChange={(picked) => {
              setPlaceMissing(false);
              setDraft({ ...draft, place: picked?.code ?? null, barangay: picked?.name ?? "" });
            }}
          />
          <Field label="Street and house number">
            <Input required value={draft.street} onChange={(e) => setDraft({ ...draft, street: e.target.value })} />
          </Field>
          <Field label="Landmark">
            <Input value={draft.landmark} onChange={(e) => setDraft({ ...draft, landmark: e.target.value })} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              Save address
            </Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="justify-self-start" onClick={() => setDraft(EMPTY)}>
          Add address
        </Button>
      )}
      {save.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(save.error, "The address could not be saved.")}
        </p>
      )}
    </section>
  );
}

export function DeleteAccountButton() {
  const remove = useDeleteAccount();
  const confirm = useConfirm();
  return (
    <div className="grid gap-1">
      <Button
        variant="danger"
        className="justify-self-start"
        disabled={remove.isPending}
        onClick={async () => {
          const answer = await confirm({
            title: "Delete your account?",
            body: "Your name, addresses and preferences are deleted. Past orders stay for the shops' records as \"Deleted customer\".",
            confirmLabel: "Delete my account",
            danger: true,
            typeToConfirm: "DELETE",
          });
          if (answer.ok) remove.mutate();
        }}
      >
        Delete my account
      </Button>
      {remove.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(remove.error, "Your account could not be deleted.")}
        </p>
      )}
    </div>
  );
}
