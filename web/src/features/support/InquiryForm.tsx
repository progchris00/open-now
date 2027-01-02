"use client";

/** C8b Inquiry form (S2-18.2): a question to a service business. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { useSendInquiry } from "@/api/support";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";

export function InquiryForm({ shopId, shopName }: { shopId: number; shopName: string }) {
  const send = useSendInquiry();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [message, setMessage] = useState("");

  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Ask {shopName}</h2>
      {send.isSuccess ? (
        <p className="text-brand">Sent. {shopName} will call or text you.</p>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate({
              shop: shopId,
              name: name.trim(),
              mobile: mobile.trim(),
              message: message.trim(),
            });
          }}
        >
          <Field label="Your name">
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Mobile number">
            <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </Field>
          <Field label="Your question">
            <Textarea required rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <p className="text-sm text-muted">No booking or payment here: the business replies by call or SMS.</p>
          {send.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(send.error, "Your inquiry could not be sent.")}
            </p>
          )}
          <Button type="submit" disabled={send.isPending}>
            Send inquiry
          </Button>
        </form>
      )}
    </Card>
  );
}
