"use client";

/** M1c: waiting for approval, with the valid-ID photo upload. */
import { errorMessage } from "@/api/client";
import { type MerchantShop, useUploadIdPhoto } from "@/api/merchant";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";

import { DocumentsCard } from "./DocumentsCard";

export function WaitingCard({ shop }: { shop: MerchantShop }) {
  const upload = useUploadIdPhoto();
  const days = shop.approval_target_days;

  return (
    <div className="mx-auto grid w-full max-w-lg gap-4">
    <Card className="grid gap-4">
      <h1 className="text-2xl font-bold">{shop.name}</h1>
      <p className="rounded-control bg-warning-soft p-3 text-warning">
        Waiting for approval. Approved within {days} {days === 1 ? "day" : "days"}; we will
        text you.
      </p>
      {shop.has_id_photo ? (
        <p className="font-bold text-brand">ID photo received.</p>
      ) : (
        <p>Add a photo of a valid ID so we can approve your shop.</p>
      )}
      <Field label="Photo of a valid ID" hint="Only Openow admins can see it.">
        <Input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={upload.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload.mutate(file);
          }}
        />
      </Field>
      {upload.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(upload.error, "The photo could not be uploaded. Try again.")}
        </p>
      )}
    </Card>
    {/* M6: approval also needs a business document, reviewed by Openow. */}
    <DocumentsCard />
    </div>
  );
}
