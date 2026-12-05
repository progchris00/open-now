"use client";

/** M1a/M1b: sign up a shop. No business papers; the ID photo comes next. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { useAreas, useCategories } from "@/api/catalog";
import { errorMessage } from "@/api/client";
import { useSignUpShop } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";

const schema = z.object({
  name: z.string().trim().min(1, "Enter the shop name."),
  category: z.string().min(1, "Pick what you sell."),
  area: z.string().min(1, "Pick your town."),
  barangay: z.string().trim().min(1, "Enter the barangay."),
  street: z.string().trim().min(1, "Enter the street."),
  landmark: z.string().trim().min(1, "Add a landmark riders can find."),
});

type Values = z.infer<typeof schema>;

export function SignUpForm() {
  const areas = useAreas();
  const categories = useCategories();
  const signUp = useSignUpShop();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { category: "", area: "" },
  });
  const errors = form.formState.errors;

  const submit = form.handleSubmit((values) => {
    const area = areas.data?.find((item) => String(item.id) === values.area);
    if (!area) return;
    signUp.mutate({
      ...values,
      area: area.id,
      // The town center until the shop sets a map pin.
      lat: area.lat,
      lng: area.lng,
    });
  });

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 xl:grid-cols-2 xl:items-start">
      <div className="hidden xl:grid xl:gap-3">
        <p className="text-4xl font-bold">Sell on Openow</p>
        <p className="text-muted">
          No business papers needed: your shop details and a photo of a valid ID.
          Customers pay cash on delivery.
        </p>
      </div>
      <Card className="grid gap-4">
        <h1 className="text-2xl font-bold">Your shop</h1>
        <form noValidate onSubmit={submit} className="grid gap-4">
          <Field label="Shop name" error={errors.name?.message}>
            <Input aria-invalid={Boolean(errors.name)} {...form.register("name")} />
          </Field>
          <Field label="Category" error={errors.category?.message}>
            <Select {...form.register("category")}>
              <option value="">Choose…</option>
              {categories.data?.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Town" error={errors.area?.message}>
            <Select {...form.register("area")}>
              <option value="">Choose…</option>
              {areas.data?.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Barangay" error={errors.barangay?.message}>
            <Input {...form.register("barangay")} />
          </Field>
          <Field label="Street" error={errors.street?.message}>
            <Input {...form.register("street")} />
          </Field>
          <Field label="Landmark" error={errors.landmark?.message}>
            <Input {...form.register("landmark")} />
          </Field>
          {signUp.isError && (
            <p role="alert" className="text-danger">
              {errorMessage(signUp.error, "Your shop could not be signed up. Try again.")}
            </p>
          )}
          <Button type="submit" size="lg" disabled={signUp.isPending}>
            {signUp.isPending ? "Sending…" : "Sign up my shop"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
