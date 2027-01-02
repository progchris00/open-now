"use client";

/**
 * P1: the owner uploads the shop's own GCash/Maya QR (up to 2). An SMS code
 * re-checks it's really the owner; customers see a new QR only after our team
 * approves it, and the old approved QR stays live until then.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { useMe } from "@/api/auth";
import { usePaymentQrs, useSendQrCode, useUploadPaymentQr } from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";

const STATUS: Record<string, string> = {
  pending: "Waiting for our check",
  approved: "Shown to customers",
  rejected: "Not accepted",
  replaced: "Replaced",
};

export function PaymentQrCard() {
  const me = useMe();
  const qrs = usePaymentQrs();
  const send = useSendQrCode();
  const upload = useUploadPaymentQr();
  const [provider, setProvider] = useState<"gcash" | "maya" | "bank" | "other">("gcash");
  const [name, setName] = useState("");
  const [last4, setLast4] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [code, setCode] = useState("");
  if (me.data?.shop_role !== "owner") return null;

  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Online payment QR</h2>
      <p className="text-sm text-muted">
        Customers pay you directly with your own QR. Openow never holds the money.
      </p>
      <ul className="grid gap-1">
        {qrs.data
          ?.filter((row) => row.status !== "replaced")
          .map((row) => (
            <li key={row.id} className="flex items-center gap-2">
              {row.provider.toUpperCase()} · {row.account_name}
              <Badge tone={row.status === "approved" ? "good" : row.status === "rejected" ? "danger" : "warning"}>
                {STATUS[row.status ?? "pending"]}
              </Badge>
              {row.reason && <span className="text-sm text-danger">{row.reason}</span>}
            </li>
          ))}
      </ul>
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!image) return;
          upload.mutate(
            { provider, account_name: name.trim(), number_last4: last4, image, code: code.trim() },
            {
              onSuccess: () => {
                setImage(null);
                setCode("");
                send.reset();
              },
            },
          );
        }}
      >
        <Field label="App">
          <Select value={provider} onChange={(e) => setProvider(e.target.value as "gcash")}>
            <option value="gcash">GCash</option>
            <option value="maya">Maya</option>
            <option value="bank">Bank</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Account name (as in the app)">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Last 4 digits of the number">
          <Input inputMode="numeric" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value)} />
        </Field>
        <Field label="QR picture">
          <Input type="file" accept="image/*" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </Field>
        {send.isSuccess ? (
          <Field label="Code we texted you">
            <Input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
        ) : (
          <Button
            variant="secondary"
            className="self-end justify-self-start"
            disabled={send.isPending}
            onClick={() => send.mutate()}
          >
            Text me a code
          </Button>
        )}
        <Button
          type="submit"
          className="self-end justify-self-start"
          disabled={!image || !code.trim() || name.trim().length < 2 || upload.isPending}
        >
          Upload QR
        </Button>
      </form>
      {(upload.isError || send.isError) && (
        <p role="alert" className="text-danger">
          {errorMessage(upload.error ?? send.error, "The QR could not be uploaded.")}
        </p>
      )}
    </Card>
  );
}
