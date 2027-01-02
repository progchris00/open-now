"use client";

/**
 * M3 Shop photo: the cover customers see on the shop card and shop page.
 * Pick, preview, then save; or remove the current one.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import { type MerchantShop, useRemoveShopPhoto, useUploadShopPhoto } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { type PhotoChoice, PhotoPicker } from "./PhotoPicker";

export function ShopPhotoCard({ shop }: { shop: MerchantShop }) {
  const upload = useUploadShopPhoto();
  const remove = useRemoveShopPhoto();
  const [choice, setChoice] = useState<PhotoChoice>(null);
  const failed = upload.error ?? remove.error;
  const busy = upload.isPending || remove.isPending;

  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Shop photo</h2>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const done = { onSuccess: () => setChoice(null) };
          if (choice instanceof File) upload.mutate(choice, done);
          else if (choice === "remove") remove.mutate(undefined, done);
        }}
      >
        <PhotoPicker label="Shop photo" current={shop.photo_url} choice={choice} onChange={setChoice} />
        {failed && (
          <p role="alert" className="text-danger">
            {errorMessage(failed, "The photo could not be saved. Try another photo.")}
          </p>
        )}
        <Button type="submit" disabled={choice === null || busy} className="justify-self-start">
          Save photo
        </Button>
      </form>
    </Card>
  );
}
